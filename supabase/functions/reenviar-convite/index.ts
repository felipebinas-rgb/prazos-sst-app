// Edge Function: reenviar-convite
// Só um ADMIN ativo pode chamar, para um usuário da própria conta que ainda não entrou.
// Reenvia o e-mail de convite (link novo; o anterior deixa de valer).
// Intervalo mínimo de 5 minutos entre envios para o mesmo usuário (limite de e-mails do Supabase).
// Publicar com "Verify JWT" desligado: a função confere o usuário por conta própria.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function resposta(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta(405, { erro: "Use POST" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const siteUrl = (Deno.env.get("SITE_URL") ?? "http://localhost:5173").replace(/\/+$/, "");

  // 1) Quem está chamando?
  const doUsuario = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: quem, error: erroQuem } = await doUsuario.auth.getUser();
  if (erroQuem || !quem?.user) return resposta(401, { erro: "Sessão inválida. Entre novamente." });

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: perfil } = await admin.from("profiles").select("papel, ativo, conta_id").eq("id", quem.user.id).single();
  if (!perfil || !perfil.ativo || perfil.papel !== "admin" || !perfil.conta_id) {
    return resposta(403, { erro: "Apenas administradores podem reenviar convites." });
  }

  // 2) Para quem?
  let corpo: { usuario_id?: string };
  try { corpo = await req.json(); } catch { return resposta(400, { erro: "JSON inválido" }); }
  const alvoId = corpo.usuario_id ?? "";
  const { data: alvo } = await admin.from("profiles").select("id, email, nome, conta_id, ativo").eq("id", alvoId).maybeSingle();
  if (!alvo || alvo.conta_id !== perfil.conta_id) return resposta(404, { erro: "Usuário não encontrado." });
  if (!alvo.ativo) return resposta(400, { erro: "Este usuário está desativado. Ative-o antes de reenviar o convite." });

  const { data: u, error: erroU } = await admin.auth.admin.getUserById(alvo.id);
  if (erroU || !u?.user) return resposta(404, { erro: "Usuário não encontrado." });
  if (u.user.last_sign_in_at) {
    return resposta(400, { erro: "Este usuário já criou a senha e entrou. Se esqueceu a senha, ele usa \"Esqueci a senha\" na tela de entrar." });
  }
  const ultimo = u.user.invited_at ? new Date(u.user.invited_at).getTime() : 0;
  const espera = Math.ceil((ultimo + 5 * 60_000 - Date.now()) / 60_000);
  if (espera > 0) return resposta(429, { erro: `Convite enviado há pouco. Aguarde ${espera} min para reenviar.` });

  // 3) Reenviar
  const { error } = await admin.auth.admin.inviteUserByEmail(alvo.email, {
    data: { nome: alvo.nome },
    redirectTo: `${siteUrl}/definir-senha`,
  });
  if (error) return resposta(500, { erro: `Não foi possível reenviar: ${error.message}` });
  return resposta(200, { ok: true, email: alvo.email });
});
