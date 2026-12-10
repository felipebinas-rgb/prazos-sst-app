import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from './supabase'
import { useAuth } from './auth'
import { VERSAO } from './legal/empresa'

// Pede ao administrador o aceite da versão atual dos Termos (bloqueia até aceitar)
// e mostra a cada usuário, uma vez, o aviso de privacidade.
// Se a tabela ainda não existir ou a consulta falhar, não atrapalha o uso.
export default function AceiteLegal() {
  const { perfil } = useAuth()
  const [estado, setEstado] = useState(null) // { termos: bool, aviso: bool }
  const [marcado, setMarcado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let vivo = true
    supabase.from('aceites').select('tipo, versao, usuario_id').then(({ data, error }) => {
      if (!vivo || error || !data) return
      const termos = data.some((a) => a.tipo === 'termos' && a.versao === VERSAO)
      const aviso = data.some((a) => a.usuario_id === perfil.id)
      setEstado({ termos, aviso })
    })
    return () => { vivo = false }
  }, [perfil.id])

  if (!estado) return null
  const pedeTermos = perfil.papel === 'admin' && !estado.termos
  const pedeAviso = !pedeTermos && !estado.aviso
  if (!pedeTermos && !pedeAviso) return null

  async function confirmar(tipo) {
    setErro('')
    setEnviando(true)
    const { error } = await supabase.rpc('registrar_aceite', { p_tipo: tipo, p_versao: VERSAO })
    setEnviando(false)
    if (error) return setErro(error.message)
    setEstado(tipo === 'termos' ? { termos: true, aviso: true } : { ...estado, aviso: true })
  }

  const links = (
    <ul className="aceite-links">
      <li><Link to="/termos" target="_blank">Termos de Uso</Link></li>
      <li><Link to="/privacidade" target="_blank">Política de Privacidade</Link></li>
      <li><Link to="/lgpd" target="_blank">Acordo de Tratamento de Dados (LGPD)</Link></li>
    </ul>
  )

  if (pedeTermos)
    return (
      <div className="fundo-dialogo aceite" role="dialog" aria-modal="true" aria-labelledby="aceite-titulo">
        <div className="dialogo">
          <h2 id="aceite-titulo">Termos de uso e proteção de dados</h2>
          <p>Para continuar usando o DocUpdate, leia e aceite os documentos abaixo (versão {VERSAO}). Eles explicam as regras do serviço e como tratamos os dados da sua empresa e dos seus colaboradores.</p>
          {links}
          <label className="check"><input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} /> Li e aceito, em nome da empresa, os Termos de Uso, a Política de Privacidade e o Acordo de Tratamento de Dados.</label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acoes"><button className="pri" disabled={!marcado || enviando} onClick={() => confirmar('termos')}>{enviando ? 'Salvando…' : 'Aceitar e continuar'}</button></div>
        </div>
      </div>
    )

  return (
    <div className="aviso-privacidade" role="region" aria-label="Aviso de privacidade">
      <p><b>Seus dados no DocUpdate.</b> Usamos seu nome e e-mail para o seu acesso e registramos as alterações que você faz, por segurança. Os dados de colaboradores pertencem à empresa que contratou o sistema. Saiba mais na <Link to="/privacidade" target="_blank">Política de Privacidade</Link>.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button className="sm" disabled={enviando} onClick={() => confirmar('aviso_privacidade')}>Entendi</button>
    </div>
  )
}
