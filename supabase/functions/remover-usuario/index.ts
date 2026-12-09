// Edge Function: remover-usuario
// Só um ADMIN ativo pode chamar. Apaga o usuário do login (auth.users); o perfil
// sai junto (on delete cascade). Os documentos que ele registrou continuam,
// só ficam sem autor (criado_por = null).
//
// Deploy:  supabase functions deploy remover-usuario
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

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

  // 1) Quem está chamando?
  const authHeader = req.headers.get("Authorization") ?? "";
  const doUsuario = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: quem, error: erroQuem } = await doUsuario.auth.getUser();
  if (erroQuem || !quem?.user) return resposta(401, { erro: "Sessão inválida. Entre novamente." });

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: perfil } = await admin
    .from("profiles").select("papel, ativo, conta_id").eq("id", quem.user.id).single();
  if (!perfil || !perfil.ativo || perfil.papel !== "admin" || !perfil.conta_id) {
    return resposta(403, { erro: "Apenas administradores podem remover usuários." });
  }

  // 2) Validar o pedido
  let corpo: { id?: string };
  try { corpo = await req.json(); } catch { return resposta(400, { erro: "JSON inválido" }); }
  const id = (corpo.id ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return resposta(400, { erro: "Usuário inválido." });
  if (id === quem.user.id) return resposta(400, { erro: "Você não pode remover a si mesmo." });

  // Só remove gente da mesma conta (cliente)
  const { data: alvo } = await admin.from("profiles").select("id").eq("id", id).eq("conta_id", perfil.conta_id).maybeSingle();
  if (!alvo) return resposta(404, { erro: "Usuário não encontrado." });

  // 3) Manter o histórico: documentos registrados por ele ficam sem autor
  const { error: erroHist } = await admin.from("registros").update({ criado_por: null }).eq("criado_por", id).eq("conta_id", perfil.conta_id);
  if (erroHist) return resposta(500, { erro: `Não foi possível preservar o histórico: ${erroHist.message}` });

  // 4) Apagar o login (o perfil sai junto)
  const { error: erroDel } = await admin.auth.admin.deleteUser(id);
  if (erroDel) {
    const msg = /not.?found/i.test(erroDel.message) ? "Usuário não encontrado." : `Não foi possível remover: ${erroDel.message}`;
    return resposta(409, { erro: msg });
  }
  // Se por algum motivo o perfil ficou órfão, apaga também
  await admin.from("profiles").delete().eq("id", id);

  return resposta(200, { ok: true });
});
