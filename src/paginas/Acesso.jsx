import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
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

// Usada pelo link do convite e pelo link de recuperação de senha.
export function DefinirSenha() {
  const { sessao } = useAuth()
  const navegar = useNavigate()
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  if (sessao === undefined) return <Moldura titulo="Abrindo o link…" />
  if (!sessao)
    return (
      <Moldura titulo="Link inválido ou expirado">
        <p>Peça um novo link em <Link to="/esqueci-senha">Esqueci minha senha</Link> ou um novo convite ao administrador.</p>
      </Moldura>
    )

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

  return (
    <Moldura titulo="Crie sua senha">
      <p className="mut">{sessao.user.email}</p>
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
