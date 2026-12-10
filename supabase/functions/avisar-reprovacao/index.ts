// Edge Function: avisar-reprovacao  (Verify JWT ligado; chamada pelo app logo após reprovar)
// Envia e-mail aos usuários da contratada dona do documento reprovado, com o motivo.
// Só o administrador ou o técnico da mesma conta pode disparar, e só para documento reprovado.
//
// Segredos: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SITE_URL
import { createClient } from "jsr:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const dataBR = (iso: string) => iso.split("-").reverse().join("/");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta(405, { erro: "Use POST" });
  const url = Deno.env.get("SUPABASE_URL")!;
  const site = (Deno.env.get("SITE_URL") ?? "https://app.docupdate.com.br").replace(/\/+$/, "");

  const doUsuario = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: quem } = await doUsuario.auth.getUser();
  if (!quem?.user) return resposta(401, { erro: "Sessão inválida. Entre novamente." });

  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: perfil } = await db.from("profiles").select("papel, ativo, conta_id, nome, email").eq("id", quem.user.id).single();
  if (!perfil?.ativo || !["admin", "tecnico"].includes(perfil.papel)) return resposta(403, { erro: "Sem permissão." });

  const { registro_id } = await req.json().catch(() => ({}));
  const { data: r } = await db.from("registros")
    .select("id, conta_id, tipo_id, alvo, ref_id, empresa_id, status, motivo_reprovacao, emissao, vencimento")
    .eq("id", registro_id ?? "").maybeSingle();
  if (!r || r.conta_id !== perfil.conta_id || r.status !== "reprovado" || !r.empresa_id) {
    return resposta(400, { erro: "Documento não encontrado ou não reprovado." });
  }

  const [{ data: tipo }, { data: item }, { data: destinos }] = await Promise.all([
    db.from("tipos_documento").select("nome").eq("conta_id", r.conta_id).eq("id", r.tipo_id).maybeSingle(),
    db.from(r.alvo === "empresa" ? "empresas" : "colaboradores").select("nome").eq("id", r.ref_id).maybeSingle(),
    db.from("profiles").select("email, nome").eq("conta_id", r.conta_id).eq("papel", "terceirizada")
      .eq("empresa_id", r.empresa_id).eq("ativo", true),
  ]);
  const para = (destinos ?? []).filter((d) => d.email);
  if (para.length === 0) return resposta(200, { ok: true, emails: 0 });

  const doc = tipo?.nome ?? r.tipo_id;
  const nomeItem = item?.nome ?? "";
  const link = `${site}/abrir?alvo=${r.alvo}&id=${r.ref_id}`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="margin:0;background:#efede8;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efede8;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:10px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1b1c1e;">
  <tr><td style="height:10px;font-size:0;background:#f5c400;background-image:repeating-linear-gradient(-45deg,#f5c400 0 14px,#111 14px 28px);">&nbsp;</td></tr>
  <tr><td style="background:#1d1f21;padding:18px 28px;"><span style="font-size:20px;font-weight:bold;color:#f4f2ec;">Doc<span style="color:#f5c400;">Update</span></span></td></tr>
  <tr><td style="padding:26px 28px 8px;">
    <h1 style="margin:0 0 12px;font-size:22px;">Documento reprovado</h1>
    <p style="margin:0 0 12px;font-size:16px;line-height:1.5;">O documento abaixo foi analisado e <b style="color:#c42619;">reprovado</b>. Ele continua pendente até um novo envio ser aprovado.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border:1px solid #e6e3dc;border-radius:8px;">
      <tr><td style="padding:12px 14px;font-size:15px;line-height:1.6;">
        <b>${esc(doc)}</b><br>${r.alvo === "empresa" ? "Empresa" : "Colaborador"}: ${esc(nomeItem)}<br>
        <span style="color:#66645e;">Emissão ${dataBR(r.emissao)} · vencimento ${dataBR(r.vencimento)}</span><br>
        <b>Motivo:</b> ${esc(r.motivo_reprovacao ?? "")}<br>
        <span style="color:#66645e;">Analisado por ${esc(perfil.nome || perfil.email || "")}</span>
      </td></tr>
    </table>
  </td></tr>
  <tr><td align="center" style="padding:18px 28px 26px;">
    <a href="${link}" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:bold;color:#111;background:#f5c400;text-decoration:none;border-radius:8px;">Corrigir e reenviar</a>
  </td></tr>
</table></td></tr></table></body></html>`;
  const texto = `Documento reprovado: ${doc} · ${nomeItem}\nMotivo: ${r.motivo_reprovacao}\nCorrigir e reenviar: ${link}\n`;

  const porta = Number(Deno.env.get("SMTP_PORT") ?? 465);
  const usuarioSmtp = Deno.env.get("SMTP_USER") ?? "naoresponda@docupdate.com.br";
  const transporte = nodemailer.createTransport({
    host: Deno.env.get("SMTP_HOST") ?? "mail.docupdate.com.br", port: porta, secure: porta === 465,
    auth: { user: usuarioSmtp, pass: Deno.env.get("SMTP_PASS") ?? "" },
  });
  let enviados = 0;
  const falhas: string[] = [];
  for (const d of para) {
    try {
      await transporte.sendMail({ from: `"DocUpdate · Avisos" <${usuarioSmtp}>`, to: d.email,
        subject: `Documento reprovado: ${doc} · ${nomeItem}`, html, text: texto });
      enviados++;
    } catch (e) { falhas.push(`${d.email}: ${(e as Error).message}`); }
  }
  return resposta(200, { ok: falhas.length === 0, emails: enviados, falhas });
});
