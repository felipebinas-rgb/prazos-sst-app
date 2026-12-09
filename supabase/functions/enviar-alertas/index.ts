// Edge Function: enviar-alertas  (chamada todo dia pelo agendamento do banco; Verify JWT desligado)
// Envia um e-mail por usuário com os documentos que chegaram a um novo aviso
// (1º, 2º ou 3º aviso antes do vencimento, ou vencido) e marca o que foi avisado.
//
// Segredos: CRON_SECRET (o mesmo guardado no Vault como 'cron_alertas'),
//           SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SITE_URL
import { createClient } from "jsr:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

type Alerta = {
  conta_id: string; registro_id: string; nivel: number; alvo: string; ref_id: string; ref_nome: string;
  tipo_nome: string; vencimento: string; dias: number; empresa_id: string | null; obra_nome: string | null;
};
type Usuario = { id: string; email: string; nome: string | null; papel: string; empresa_id: string | null; conta_id: string };

const ALVO: Record<string, string> = { colaborador: "Colaborador", obra: "Obra", equipamento: "Equipamento", empresa: "Empresa" };
const NIVEL: Record<number, string> = { 1: "1º aviso", 2: "2º aviso", 3: "3º aviso", 4: "Vencido" };
const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const dataBR = (iso: string) => iso.split("-").reverse().join("/");
const prazo = (d: number) => d < 0 ? `venceu há ${-d} dia${d === -1 ? "" : "s"}` : d === 0 ? "vence hoje" : `vence em ${d} dia${d === 1 ? "" : "s"}`;

function html(nome: string | null, itens: Alerta[], site: string) {
  const vencidos = itens.filter((i) => i.nivel === 4).length;
  const linhas = itens.map((i) => `
    <tr>
      <td style="padding:10px 8px;border-top:1px solid #e6e3dc;font-size:14px;line-height:1.4;">
        <a href="${site}/abrir?alvo=${i.alvo}&id=${i.ref_id}" style="color:#1b1c1e;font-weight:bold;text-decoration:underline;">${esc(i.tipo_nome)}</a><br><span style="color:#66645e;">${ALVO[i.alvo] ?? i.alvo}: ${esc(i.ref_nome)}${i.obra_nome && i.alvo !== "obra" ? ` · ${esc(i.obra_nome)}` : ""}</span>
      </td>
      <td style="padding:10px 8px;border-top:1px solid #e6e3dc;font-size:14px;line-height:1.4;text-align:right;white-space:nowrap;">
        <b style="color:${i.dias < 0 ? "#c42619" : i.dias <= 30 ? "#a95300" : "#7a6400"};">${prazo(i.dias)}</b><br><span style="color:#66645e;">${dataBR(i.vencimento)}</span>
      </td>
    </tr>`).join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#efede8;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efede8;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:10px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1b1c1e;">
  <tr><td style="height:10px;line-height:10px;font-size:0;background:#f5c400;background-image:repeating-linear-gradient(-45deg,#f5c400 0 14px,#111 14px 28px);">&nbsp;</td></tr>
  <tr><td style="background:#1d1f21;padding:18px 28px;"><span style="font-size:20px;font-weight:bold;color:#f4f2ec;">Doc<span style="color:#f5c400;">Update</span></span></td></tr>
  <tr><td style="padding:26px 28px 6px;">
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;">Documentos perto do vencimento</h1>
    <p style="margin:0 0 8px;font-size:16px;line-height:1.5;">${nome ? `Olá, ${esc(nome)}!` : "Olá!"}</p>
    <p style="margin:0 0 8px;font-size:16px;line-height:1.5;">${itens.length} documento${itens.length === 1 ? "" : "s"} ${itens.length === 1 ? "entrou" : "entraram"} no prazo de aviso${vencidos ? `, sendo ${vencidos} já vencido${vencidos === 1 ? "" : "s"}` : ""}. Clique no nome do documento para abrir e renovar:</p>
  </td></tr>
  <tr><td style="padding:4px 20px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhas}</table></td></tr>
  <tr><td align="center" style="padding:16px 28px 26px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:8px;background:#f5c400;">
      <a href="${site}" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:bold;color:#111;text-decoration:none;border-radius:8px;">Abrir e renovar</a>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:16px 28px;border-top:1px solid #dcd9d1;font-size:12px;line-height:1.5;color:#8a8780;text-align:center;">
    Você recebe este aviso porque tem acesso a esta conta no DocUpdate. Os prazos dos avisos são definidos em Matrizes e prazos.<br><br>
    <span style="vertical-align:middle;">Desenvolvido por</span>
    <img src="${site}/logo-docupdate.png" alt="DocUpdate" width="82" height="30" style="vertical-align:middle;border:0;display:inline-block;margin-left:6px;">
  </td></tr>
</table></td></tr></table></body></html>`;
}

function texto(itens: Alerta[], site: string) {
  return "Documentos perto do vencimento:\n\n" +
    itens.map((i) => `- ${i.tipo_nome} | ${ALVO[i.alvo] ?? i.alvo}: ${i.ref_nome} | ${prazo(i.dias)} (${dataBR(i.vencimento)})\n  ${site}/abrir?alvo=${i.alvo}&id=${i.ref_id}`).join("\n") +
    `\n\nAbrir: ${site}\n`;
}

Deno.serve(async (req) => {
  const segredo = Deno.env.get("CRON_SECRET");
  if (!segredo || req.headers.get("x-cron-secret") !== segredo) {
    return new Response(JSON.stringify({ erro: "não autorizado" }), { status: 401 });
  }
  const url = new URL(req.url);
  const simular = url.searchParams.get("simular") === "1";   // lista sem enviar nem marcar
  const site = (Deno.env.get("SITE_URL") ?? "https://app.docupdate.com.br").replace(/\/+$/, "");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { data: alertas, error } = await db.rpc("alertas_do_dia");
  if (error) return new Response(JSON.stringify({ erro: error.message }), { status: 500 });
  const lista = (alertas ?? []) as Alerta[];
  if (lista.length === 0) return new Response(JSON.stringify({ ok: true, alertas: 0, emails: 0 }));

  const contas = [...new Set(lista.map((a) => a.conta_id))];
  const { data: usuarios, error: eU } = await db.from("profiles")
    .select("id, email, nome, papel, empresa_id, conta_id").in("conta_id", contas).eq("ativo", true);
  if (eU) return new Response(JSON.stringify({ erro: eU.message }), { status: 500 });

  // Interna (admin, técnico) recebe tudo da conta; contratada só o que é da empresa dela
  const envios = ((usuarios ?? []) as Usuario[]).filter((u) => u.email).map((u) => ({
    u,
    itens: lista.filter((a) => a.conta_id === u.conta_id &&
      (u.papel !== "terceirizada" || (u.empresa_id && a.empresa_id === u.empresa_id))),
  })).filter((e) => e.itens.length > 0);

  if (simular) {
    return new Response(JSON.stringify({ ok: true, simulacao: true, alertas: lista.length,
      emails: envios.map((e) => ({ para: e.u.email, itens: e.itens.length })) }));
  }

  const transporte = nodemailer.createTransport({
    host: Deno.env.get("SMTP_HOST") ?? "mail.docupdate.com.br",
    port: Number(Deno.env.get("SMTP_PORT") ?? 465),
    secure: Number(Deno.env.get("SMTP_PORT") ?? 465) === 465,
    auth: { user: Deno.env.get("SMTP_USER") ?? "naoresponda@docupdate.com.br", pass: Deno.env.get("SMTP_PASS") ?? "" },
  });
  const remetente = `"DocUpdate · Avisos" <${Deno.env.get("SMTP_USER") ?? "naoresponda@docupdate.com.br"}>`;

  const falhas: string[] = [];
  let enviados = 0;
  for (const { u, itens } of envios) {
    const n = itens.length;
    try {
      await transporte.sendMail({
        from: remetente, to: u.email,
        subject: `${n} documento${n === 1 ? "" : "s"} perto do vencimento${itens.some((i) => i.nivel === 4) ? " (há vencidos)" : ""}`,
        html: html(u.nome, itens, site), text: texto(itens, site),
      });
      enviados++;
    } catch (e) {
      falhas.push(`${u.email}: ${(e as Error).message}`);
    }
  }

  // Marca como avisado só se pelo menos um e-mail saiu (se o SMTP falhou, tenta de novo amanhã)
  if (enviados > 0 || envios.length === 0) {
    const marcar = lista.map((a) => ({ registro_id: a.registro_id, conta_id: a.conta_id, nivel: a.nivel, enviado_em: new Date().toISOString() }));
    const { error: eM } = await db.from("alertas_enviados").upsert(marcar, { onConflict: "registro_id" });
    if (eM) falhas.push(`marcar: ${eM.message}`);
  }

  return new Response(JSON.stringify({ ok: falhas.length === 0, alertas: lista.length, emails: enviados, falhas }));
});
