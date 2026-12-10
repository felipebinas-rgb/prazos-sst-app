// Edge Function: criar-conta  (PÚBLICA — publicar com "Verify JWT" desligado)
// Cadastro de um novo cliente: cria a conta em período de teste, copia o
// catálogo padrão de documentos e convida o responsável por e-mail para
// criar a senha. O responsável entra como administrador da conta.
//
// Deploy:  supabase functions deploy criar-conta --no-verify-jwt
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

const digitos = (s: string) => (s || "").replace(/\D/g, "");

function cnpjValido(v: string) {
  const d = digitos(v);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

const texto = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta(405, { erro: "Use POST" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const siteUrl = (Deno.env.get("SITE_URL") ?? "http://localhost:5173").replace(/\/+$/, "");
  const admin = createClient(url, service, { auth: { persistSession: false } });

  // 1) Ler e validar
  let corpo: Record<string, unknown>;
  try { corpo = await req.json(); } catch { return resposta(400, { erro: "JSON inválido" }); }
  if (texto(corpo.site)) return resposta(200, { ok: true }); // campo-armadilha para robôs

  const razao = texto(corpo.razao_social);
  const fantasia = texto(corpo.nome_fantasia);
  const cnpj = texto(corpo.cnpj, 20);
  const telefone = texto(corpo.telefone, 20);
  const nome = texto(corpo.responsavel_nome);
  const email = texto(corpo.responsavel_email).toLowerCase();
  const cargo = texto(corpo.responsavel_cargo);
  const telResp = texto(corpo.responsavel_telefone, 20);
  const versaoTermos = texto(corpo.aceite_termos, 20); // versão dos Termos que a pessoa aceitou na tela

  if (!razao) return resposta(400, { erro: "Informe a razão social." });
  if (!cnpjValido(cnpj)) return resposta(400, { erro: "CNPJ inválido. Confira os números." });
  if (digitos(telefone).length < 10) return resposta(400, { erro: "Informe um telefone com DDD." });
  if (!nome) return resposta(400, { erro: "Informe o nome do responsável." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return resposta(400, { erro: "E-mail inválido." });
  // Verificação anti-robô (Cloudflare Turnstile): só vale quando o secret TURNSTILE_SECRET existe
  const segredoCaptcha = Deno.env.get("TURNSTILE_SECRET");
  if (segredoCaptcha) {
    const form = new URLSearchParams({ secret: segredoCaptcha, response: texto(corpo.captcha, 4096) });
    const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (ip) form.set("remoteip", ip);
    let valido = false;
    try {
      const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
      valido = (await r.json())?.success === true;
    } catch { valido = false; }
    if (!valido) return resposta(400, { erro: "A verificação anti-robô falhou ou expirou. Aguarde ela concluir e tente de novo." });
  }
  if (!versaoTermos) return resposta(400, { erro: "Para criar a conta, aceite os Termos de Uso, a Política de Privacidade e o Acordo de Tratamento de Dados." });

  // CNPJ já cadastrado? (compara só os dígitos)
  const { data: existentes } = await admin.from("contas").select("cnpj").not("cnpj", "is", null);
  if ((existentes ?? []).some((c: { cnpj: string }) => digitos(c.cnpj) === digitos(cnpj))) {
    return resposta(409, { erro: "Já existe uma conta com este CNPJ. Fale com o administrador dela ou com o suporte." });
  }

  // 2) Criar a conta em teste
  const { data: cfg } = await admin.from("plataforma_config").select("dias_teste").maybeSingle();
  const dias = cfg?.dias_teste ?? 7;
  const fim = new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);
  const { data: conta, error: erroConta } = await admin.from("contas").insert({
    razao_social: razao,
    nome_fantasia: fantasia || null,
    cnpj,
    telefone,
    responsavel_nome: nome,
    responsavel_email: email,
    responsavel_cargo: cargo || null,
    responsavel_telefone: telResp || null,
    email_financeiro: email,
    situacao: dias > 0 ? "teste" : "inadimplente",
    teste_ate: fim,
  }).select("id").single();
  if (erroConta || !conta) return resposta(500, { erro: `Não foi possível criar a conta: ${erroConta?.message ?? ""}` });

  const desfazer = async () => { await admin.from("contas").delete().eq("id", conta.id); };

  // 3) Catálogo padrão (documentos, funções, matriz, a própria construtora)
  const { error: erroSemear } = await admin.rpc("semear_conta", { p_conta: conta.id, p_empresa: fantasia || razao });
  if (erroSemear) { await desfazer(); return resposta(500, { erro: `Não foi possível preparar a conta: ${erroSemear.message}` }); }

  // 4) Convidar o responsável (ele cria a senha pelo link do e-mail)
  const { data: convite, error: erroConvite } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { nome },
    redirectTo: `${siteUrl}/definir-senha`,
  });
  if (erroConvite || !convite?.user) {
    await desfazer();
    const msg = /already|registered|exists/i.test(erroConvite?.message ?? "")
      ? "Este e-mail já tem cadastro. Use outro e-mail ou entre com a sua senha."
      : `Não foi possível enviar o e-mail de acesso: ${erroConvite?.message ?? "erro desconhecido"}`;
    return resposta(409, { erro: msg });
  }

  // 5) Responsável vira administrador ativo da conta
  const { error: erroPerfil } = await admin.from("profiles").upsert({
    id: convite.user.id,
    conta_id: conta.id,
    email,
    nome,
    papel: "admin",
    empresa_id: null,
    ativo: true,
  });
  if (erroPerfil) return resposta(500, { erro: `Conta criada, mas o perfil falhou: ${erroPerfil.message}` });

  // 6) Registro do aceite (se falhar, o app pede o aceite de novo no primeiro acesso)
  await admin.from("aceites").insert({
    conta_id: conta.id, usuario_id: convite.user.id, email, tipo: "termos", versao: versaoTermos,
  });

  return resposta(200, { ok: true, dias, teste_ate: fim });
});
