// Edge Function: convidar-usuario
// Só um ADMIN ativo pode chamar. Envia o convite por e-mail (o usuário define
// a própria senha pelo link) e já grava a conta, o papel e a empresa no perfil.
// O convidado entra na mesma conta (cliente) de quem convidou.
//
// Deploy:  supabase functions deploy convidar-usuario
// Segredo: supabase secrets set SITE_URL=https://seu-dominio.com.br
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const PAPEIS = ["admin", "tecnico", "operador", "terceirizada"];

function resposta(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta(405, { erro: "Use POST" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  // Ex.: https://prazos.suaempresa.com.br ou https://usuario.github.io/prazos-sst-app
  const siteUrl = (Deno.env.get("SITE_URL") ?? "http://localhost:5173").replace(/\/+$/, "");

  // 1) Quem está chamando?
  const authHeader = req.headers.get("Authorization") ?? "";
  const doUsuario = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: quem, error: erroQuem } = await doUsuario.auth.getUser();
  if (erroQuem || !quem?.user) return resposta(401, { erro: "Sessão inválida. Entre novamente." });

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: perfil } = await admin
    .from("profiles").select("papel, ativo, conta_id").eq("id", quem.user.id).single();
  if (!perfil || !perfil.ativo || perfil.papel !== "admin" || !perfil.conta_id) {
    return resposta(403, { erro: "Apenas administradores podem convidar usuários." });
  }
  const contaId = perfil.conta_id as string;

  // 2) Validar o pedido
  let corpo: { email?: string; nome?: string; papel?: string; empresa_id?: string | null };
  try { corpo = await req.json(); } catch { return resposta(400, { erro: "JSON inválido" }); }
  const email = (corpo.email ?? "").trim().toLowerCase();
  const nome = (corpo.nome ?? "").trim();
  const papel = corpo.papel ?? "";
  const empresaId = corpo.empresa_id || null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return resposta(400, { erro: "E-mail inválido." });
  if (!nome) return resposta(400, { erro: "Informe o nome." });
  if (!PAPEIS.includes(papel)) return resposta(400, { erro: "Perfil inválido." });
  if (papel === "terceirizada" && !empresaId) {
    return resposta(400, { erro: "Usuário de contratada precisa estar ligado a uma empresa." });
  }
  if (empresaId) {
    const { data: emp } = await admin.from("empresas").select("id").eq("id", empresaId).eq("conta_id", contaId).maybeSingle();
    if (!emp) return resposta(400, { erro: "Empresa não encontrada." });
  }

  // 3) Convidar (cria o usuário em auth.users e envia o e-mail)
  const { data: convite, error: erroConvite } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { nome },
    redirectTo: `${siteUrl}/definir-senha`,
  });
  if (erroConvite || !convite?.user) {
    const msg = /already|registered|exists/i.test(erroConvite?.message ?? "")
      ? "Este e-mail já tem cadastro. Ajuste o perfil dele na lista de usuários."
      : `Não foi possível enviar o convite: ${erroConvite?.message ?? "erro desconhecido"}`;
    return resposta(409, { erro: msg });
  }

  // 4) Ativar o perfil com o papel escolhido (o gatilho criou-o inativo)
  const { error: erroPerfil } = await admin.from("profiles").upsert({
    id: convite.user.id,
    conta_id: contaId,
    email,
    nome,
    papel,
    empresa_id: papel === "terceirizada" ? empresaId : null,
    ativo: true,
  });
  if (erroPerfil) return resposta(500, { erro: `Convite enviado, mas o perfil falhou: ${erroPerfil.message}` });

  return resposta(200, { ok: true, id: convite.user.id });
});
