import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase, urlInicial } from '../supabase'
import { useAuth } from '../auth'
import { traduzErro } from '../lib'

function Moldura({ titulo, children }) {
  return (
    <div className="acesso">
      <div className="zebra" />
      <div className="acesso-caixa">
        <p className="marca">Prazos <span>SST</span> · Obras</p>
        <h1>{titulo}</h1>
        {children}
      </div>
      <footer className="rodape">
        <span>Desenvolvido por</span>
        <img src={`${import.meta.env.BASE_URL}logo-docupdate-escuro.png`} alt="DocUpdate" height="36" />
      </footer>
    </div>
  )
}

export function Entrar() {
  const { sessao } = useAuth()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  if (sessao) return <Navigate to="/" replace />

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
    setEnviando(false)
    if (error) setErro(traduzErro(error))
  }

  return (
    <Moldura titulo="Entrar">
      <form onSubmit={enviar} className="form">
        <label>E-mail<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Senha<input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="pri" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
        <Link to="/esqueci-senha">Esqueci minha senha</Link>
      </form>
      <p className="mut">O acesso é por convite. Peça ao administrador de SST da sua empresa.</p>
    </Moldura>
  )
}

export function EsqueciSenha() {
  const [email, setEmail] = useState('')
  const [feito, setFeito] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    setEnviando(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}definir-senha`,
    })
    setEnviando(false)
    // Mesma resposta exista ou não o e-mail, para não revelar quem tem cadastro.
    if (error && /rate limit|fetch/i.test(error.message)) setErro(traduzErro(error))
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

export { Moldura }
