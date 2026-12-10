import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase, urlInicial } from '../supabase'
import { useAuth } from '../auth'
import { LinksLegais } from './Legal'
import { Captcha, captchaAtivo } from '../captcha'
import { VERSAO } from '../legal/empresa'
import { traduzErro, mascara, cnpjValido, digitos } from '../lib'

function Moldura({ titulo, children }) {
  return (
    <div className="acesso">
      <div className="zebra" />
      <div className="acesso-caixa">
        <p className="marca">Doc<span>Update</span></p>
        <h1>{titulo}</h1>
        {children}
      </div>
      <footer className="rodape">
        <span>Desenvolvido por</span>
        <img src={`${import.meta.env.BASE_URL}logo-docupdate-escuro.png`} alt="DocUpdate" height="36" />
      </footer>
      <LinksLegais />
    </div>
  )
}

export function Entrar() {
  const { sessao } = useAuth()
  const diasTeste = useDiasTeste()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [captcha, setCaptcha] = useState(null)
  const refCaptcha = useRef(null)

  if (sessao) {
    let destino = '/'
    try { destino = sessionStorage.getItem('voltarPara') || '/'; sessionStorage.removeItem('voltarPara') } catch { /* sem storage */ }
    return <Navigate to={destino.startsWith('/') ? destino : '/'} replace />
  }

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (captchaAtivo && !captcha) return setErro('Aguarde a verificação anti-robô terminar e tente de novo.')
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha, options: captchaAtivo ? { captchaToken: captcha } : undefined })
    setEnviando(false)
    if (error) { setErro(traduzErro(error)); refCaptcha.current?.reset() }
  }

  return (
    <Moldura titulo="Entrar">
      <form onSubmit={enviar} className="form">
        <label>E-mail<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Senha<input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <Captcha ref={refCaptcha} onToken={setCaptcha} />
        <button className="pri" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
        <Link to="/esqueci-senha">Esqueci minha senha</Link>
      </form>
      <div className="chamada-teste">
        <p><b>Sua empresa ainda não usa?</b> Teste grátis{diasTeste ? ` por ${diasTeste} dias` : ''}, sem cartão.</p>
        <Link to="/criar-conta" className="botao-link">Criar conta da empresa</Link>
      </div>
      <p className="mut">Funcionário ou contratada: peça o convite ao administrador de SST da sua empresa.</p>
    </Moldura>
  )
}

// Dias de teste grátis (configurados pela plataforma), para os textos públicos
function useDiasTeste() {
  const [dias, setDias] = useState(null)
  useEffect(() => {
    supabase.from('plataforma_config').select('dias_teste').maybeSingle().then(({ data }) => setDias(data?.dias_teste ?? null))
  }, [])
  return dias
}

// Cadastro público de uma empresa nova (cria a conta em teste e envia o e-mail de acesso)
export function CriarConta() {
  const { sessao } = useAuth()
  const diasTeste = useDiasTeste()
  const vazio = { razao_social: '', nome_fantasia: '', cnpj: '', telefone: '', responsavel_nome: '', responsavel_email: '', responsavel_cargo: '', responsavel_telefone: '', site: '' }
  const [form, setForm] = useState(vazio)
  const [aceite, setAceite] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [captcha, setCaptcha] = useState(null)
  const refCaptcha = useRef(null)
  const [feito, setFeito] = useState(null)

  if (sessao) return <Navigate to="/" replace />

  const campo = (k, fmt) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: fmt ? fmt(e.target.value) : e.target.value })) })

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (!cnpjValido(form.cnpj)) return setErro('CNPJ inválido. Confira os números.')
    if (digitos(form.telefone).length < 10) return setErro('Informe o telefone da empresa com DDD.')
    if (!aceite) return setErro('Para criar a conta, confirme que responde pela empresa e aceita os Termos.')
    if (captchaAtivo && !captcha) return setErro('Aguarde a verificação anti-robô terminar e tente de novo.')
    setEnviando(true)
    const { data, error } = await supabase.functions.invoke('criar-conta', { body: { ...form, aceite_termos: VERSAO, captcha } })
    setEnviando(false)
    refCaptcha.current?.reset()
    if (error) {
      let msg = error.message
      try { msg = (await error.context.json()).erro || msg } catch { /* mensagem padrão */ }
      return setErro(msg)
    }
    if (data?.erro) return setErro(data.erro)
    setFeito({ email: form.responsavel_email, dias: data?.dias, ate: data?.teste_ate })
  }

  if (feito)
    return (
      <Moldura titulo="Conta criada!">
        <p>Enviamos um e-mail para <b>{feito.email}</b> com o link para criar a sua senha.</p>
        <p>Abra o e-mail, clique em <b>Criar minha senha</b> e depois em <b>Continuar</b>. Se não chegar em alguns minutos, veja a caixa de spam.</p>
        {feito.ate && <p className="mut">Teste grátis até {feito.ate.split('-').reverse().join('/')}.</p>}
        <p><Link to="/entrar">Ir para o login</Link></p>
      </Moldura>
    )

  return (
    <Moldura titulo="Criar conta da empresa">
      <p className="mut">{diasTeste ? `${diasTeste} dias grátis para testar com a sua equipe. ` : ''}Não pedimos cartão agora.</p>
      <form onSubmit={enviar} className="form">
        <label>Razão social<input type="text" required autoComplete="organization" {...campo('razao_social')} /></label>
        <label>Nome fantasia (opcional)<input type="text" {...campo('nome_fantasia')} /></label>
        <label>CNPJ<input type="text" required inputMode="numeric" placeholder="00.000.000/0000-00" {...campo('cnpj', mascara.cnpj)} /></label>
        <label>Telefone da empresa<input type="tel" required placeholder="(00) 00000-0000" {...campo('telefone', mascara.tel)} /></label>
        <label>Seu nome<input type="text" required autoComplete="name" {...campo('responsavel_nome')} /></label>
        <label>Seu e-mail (será o login de administrador)<input type="email" required autoComplete="email" {...campo('responsavel_email')} /></label>
        <label>Seu cargo (opcional)<input type="text" {...campo('responsavel_cargo')} /></label>
        <label>Seu celular (opcional)<input type="tel" placeholder="(00) 00000-0000" {...campo('responsavel_telefone', mascara.tel)} /></label>
        {/* campo-armadilha para robôs: fica escondido para pessoas */}
        <label className="armadilha" aria-hidden="true">Site<input type="text" tabIndex={-1} autoComplete="off" {...campo('site')} /></label>
        <label className="check"><input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} /> <span>Declaro que respondo por esta empresa e aceito, em nome dela, os <Link to="/termos" target="_blank">Termos de Uso</Link>, a <Link to="/privacidade" target="_blank">Política de Privacidade</Link> e o <Link to="/lgpd" target="_blank">Acordo de Tratamento de Dados</Link>.</span></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <Captcha ref={refCaptcha} onToken={setCaptcha} />
        <button className="pri" disabled={enviando}>{enviando ? 'Criando…' : 'Criar conta e começar o teste'}</button>
      </form>
      <p><Link to="/entrar">Já tenho conta</Link></p>
    </Moldura>
  )
}

export function EsqueciSenha() {
  const [email, setEmail] = useState('')
  const [feito, setFeito] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [captcha, setCaptcha] = useState(null)
  const refCaptcha = useRef(null)

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (captchaAtivo && !captcha) return setErro('Aguarde a verificação anti-robô terminar e tente de novo.')
    setEnviando(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}definir-senha`,
      ...(captchaAtivo ? { captchaToken: captcha } : {}),
    })
    refCaptcha.current?.reset()
    setEnviando(false)
    // Mesma resposta exista ou não o e-mail, para não revelar quem tem cadastro.
    if (error && /rate limit|fetch|captcha/i.test(error.message)) setErro(traduzErro(error))
    else setFeito(true)
  }

  return (
    <Moldura titulo="Recuperar senha">
      {feito ? (
        <p>Se esse e-mail tiver cadastro, você vai receber um link para criar uma senha nova. Confira também a caixa de spam.</p>
      ) : (
        <form onSubmit={enviar} className="form">
          <label>E-mail cadastrado<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <Captcha ref={refCaptcha} onToken={setCaptcha} />
          <button className="pri" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar link'}</button>
        </form>
      )}
      <p><Link to="/entrar">Voltar para o login</Link></p>
    </Moldura>
  )
}

// Lê os parâmetros que o link do e-mail trouxe (no ?busca ou no #hash).
function parametrosDoLink() {
  if (!urlInicial.caminho.replace(/\/+$/, '').endsWith('/definir-senha')) return {}
  const p = new URLSearchParams(urlInicial.busca)
  const h = new URLSearchParams(urlInicial.hash.replace(/^#/, ''))
  const ler = (k) => p.get(k) ?? h.get(k)
  return {
    tokenHash: ler('token_hash'),
    tipo: ler('type'),
    accessToken: h.get('access_token'),
    erro: ler('error_description') || ler('error'),
  }
}

// Id do usuário dentro de um access_token (JWT), sem validar a assinatura.
function idDoToken(token) {
  try {
    const parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(parte)).sub
  } catch {
    return null
  }
}

// Usada pelo link do convite e pelo link de recuperação de senha.
// Só aceita a sessão criada pelo próprio link: nunca uma sessão que já estava
// aberta no navegador (ex.: o admin logado abrindo o convite de outra pessoa).
export function DefinirSenha() {
  const { sessao } = useAuth()
  const navegar = useNavigate()
  const [link] = useState(parametrosDoLink)
  const [estado, setEstado] = useState(link.tokenHash ? 'confirmar' : 'verificando')
  const [usuario, setUsuario] = useState(null)
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  // Link antigo (#access_token=...) ou link com erro.
  useEffect(() => {
    if (link.tokenHash || estado !== 'verificando') return
    if (link.erro || !link.accessToken) {
      setEstado('invalido')
      return
    }
    if (sessao === undefined) return
    const idDoLink = idDoToken(link.accessToken)
    if (sessao && idDoLink && sessao.user.id === idDoLink) {
      setUsuario(sessao.user)
      setEstado('pronto')
    } else if (sessao !== undefined) {
      // Dá um instante para o supabase-js trocar a sessão pela do link.
      const t = setTimeout(() => setEstado('invalido'), 4000)
      return () => clearTimeout(t)
    }
  }, [link, sessao, estado])

  // Link novo (?token_hash=...): só valida quando a pessoa clica, para que
  // o antivírus do e-mail não gaste o link antes dela.
  async function continuar() {
    setEstado('verificando')
    await supabase.auth.signOut({ scope: 'local' })
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: link.tokenHash,
      type: link.tipo === 'recovery' ? 'recovery' : 'invite',
    })
    if (error || !data?.user) {
      setErro(error ? traduzErro(error) : '')
      setEstado('invalido')
      return
    }
    window.history.replaceState(null, '', window.location.pathname)
    setUsuario(data.user)
    setEstado('pronto')
  }

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (senha.length < 8) return setErro('A senha precisa ter pelo menos 8 caracteres.')
    if (senha !== confirma) return setErro('As duas senhas não são iguais.')
    setEnviando(true)
    const { error } = await supabase.auth.updateUser({ password: senha })
    setEnviando(false)
    if (error) setErro(traduzErro(error))
    else navegar('/', { replace: true })
  }

  if (estado === 'confirmar')
    return (
      <Moldura titulo="Criar sua senha">
        <p>Clique em continuar para validar o link recebido por e-mail.</p>
        <button className="pri" onClick={continuar}>Continuar</button>
      </Moldura>
    )
  if (estado === 'verificando') return <Moldura titulo="Abrindo o link…" />
  if (estado === 'invalido')
    return (
      <Moldura titulo="Link inválido ou expirado">
        {erro && <p className="erro" role="alert">{erro}</p>}
        <p>Este link já foi usado ou venceu. Peça um novo convite ao administrador ou um novo link em <Link to="/esqueci-senha">Esqueci minha senha</Link>.</p>
        <p className="mut">Dica: abra o link em uma janela anônima ou em um navegador onde ninguém esteja logado no app.</p>
      </Moldura>
    )

  return (
    <Moldura titulo="Crie sua senha">
      <p className="mut">{usuario?.email}</p>
      <form onSubmit={enviar} className="form">
        <label>Nova senha (mín. 8 caracteres)<input type="password" autoComplete="new-password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        <label>Repita a senha<input type="password" autoComplete="new-password" required value={confirma} onChange={(e) => setConfirma(e.target.value)} /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="pri" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar e entrar'}</button>
      </form>
    </Moldura>
  )
}

export function AcessoPendente() {
  const { perfil, sair } = useAuth()
  return (
    <Moldura titulo="Acesso pendente">
      <p>Sua conta ({perfil?.email}) ainda não foi liberada ou foi desativada. Fale com o administrador de SST.</p>
      <button onClick={sair}>Sair</button>
    </Moldura>
  )
}

// Conta com teste vencido, pagamento pendente ou cancelada
export function AssinaturaBloqueada({ motivo }) {
  const { perfil, sair } = useAuth()
  const navegar = useNavigate()
  const admin = perfil?.papel === 'admin'
  const titulo = { teste_vencido: 'O período de teste terminou', inadimplente: 'Pagamento pendente', cancelada: 'Assinatura cancelada' }[motivo]
  return (
    <Moldura titulo={titulo}>
      <p>A conta <b>{perfil?.contas?.nome_fantasia || perfil?.contas?.razao_social}</b> está sem acesso no momento. Os dados continuam guardados.</p>
      {admin
        ? <p>Para voltar a usar, regularize a assinatura em <b>Minha conta</b>.</p>
        : <p>Fale com o administrador da sua empresa para regularizar a assinatura.</p>}
      <div className="acts esq">
        {admin && <button className="pri" onClick={() => navegar('/conta')}>Ir para Minha conta</button>}
        <button onClick={sair}>Sair</button>
      </div>
    </Moldura>
  )
}

export { Moldura }
