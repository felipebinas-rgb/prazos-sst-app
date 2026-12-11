import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { Dialogo } from '../componentes'
import { PAPEL, traduzErro } from '../lib'

export default function Usuarios() {
  const { perfil: eu } = useAuth()
  const [usuarios, setUsuarios] = useState([])
  const [empresas, setEmpresas] = useState([])
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [convidando, setConvidando] = useState(false)
  const [pendentes, setPendentes] = useState({}) // id -> data do último convite (quem ainda não criou a senha)
  const [reenviando, setReenviando] = useState(null)

  const carregar = useCallback(async () => {
    const [u, e, p] = await Promise.all([
      supabase.from('profiles').select('id, email, nome, papel, empresa_id, ativo, criado_em').order('nome'),
      supabase.from('empresas').select('id, nome, propria').eq('propria', false).eq('ativa', true).order('nome'),
      supabase.rpc('convites_pendentes'),
    ])
    if (u.error || e.error) setErro(traduzErro(u.error || e.error))
    setUsuarios(u.data ?? []); setEmpresas(e.data ?? [])
    setPendentes(Object.fromEntries((p.data ?? []).map((x) => [x.id, x.convidado_em])))
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function alterar(u, mudancas) {
    setErro(''); setAviso('')
    const novo = { ...u, ...mudancas }
    if (novo.papel === 'terceirizada' && !novo.empresa_id && novo.ativo) {
      if ('ativo' in mudancas) return setErro('Escolha a empresa deste usuário antes de ativá-lo.')
      // Virou contratada sem empresa: fica suspenso até o admin escolher a empresa
      mudancas.ativo = false
      setAviso(`${u.email} ficou suspenso: escolha a empresa dele e clique em Ativar.`)
    }
    if (novo.papel !== 'terceirizada') mudancas.empresa_id = null
    const { error } = await supabase.from('profiles').update(mudancas).eq('id', u.id)
    if (error) setErro(traduzErro(error))
    await carregar()
  }

  async function reenviar(u) {
    if (!window.confirm(`Reenviar o convite para ${u.email}?\n\nConfira se o e-mail está certo. O link anterior deixa de valer.`)) return
    setErro(''); setAviso(''); setReenviando(u.id)
    const { data, error } = await supabase.functions.invoke('reenviar-convite', { body: { usuario_id: u.id } })
    setReenviando(null)
    if (error) {
      let msg = error.message
      try { msg = (await error.context.json()).erro ?? msg } catch { /* mantém a mensagem */ }
      return setErro(msg)
    }
    setAviso(`Convite reenviado para ${data?.email ?? u.email}. O link do e-mail anterior deixou de valer.`)
    await carregar()
  }

  async function remover(u) {
    setErro(''); setAviso('')
    const quem = u.nome ? `${u.nome} (${u.email})` : u.email
    if (!window.confirm(`Remover ${quem}?\n\nA pessoa perde o acesso e o login é apagado. Os documentos que ela registrou continuam no sistema, sem o nome dela como autor.\n\nIsso não pode ser desfeito. Para só bloquear o acesso, use "Desativar".`)) return
    const { data, error } = await supabase.functions.invoke('remover-usuario', { body: { id: u.id } })
    if (error) {
      let msg = error.message
      try { msg = (await error.context.json()).erro || msg } catch { /* mantém a mensagem padrão */ }
      setErro(msg)
    } else if (data?.erro) setErro(data.erro)
    else setAviso(`${u.email} foi removido.`)
    await carregar()
  }

  return (
    <>
      <h2>Usuários</h2>
      <p className="sub">O acesso é só por convite. Quem é desativado perde o acesso na hora e pode ser reativado. Quem é removido tem o login apagado; o histórico do que registrou continua.</p>
      <div className="tools"><button className="pri" onClick={() => setConvidando(true)}>Convidar usuário</button></div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {aviso && <p className="ok-msg" role="status">{aviso}</p>}

      <table className="stack">
        <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Empresa</th><th>Acesso</th></tr></thead>
        <tbody>
          {usuarios.map((u) => {
            const souEu = u.id === eu.id
            return (
              <tr key={u.id} className={u.ativo ? '' : 'desligado'}>
                <td data-l="Nome"><b>{u.nome || '—'}</b>{souEu && <span className="mut peq"> (você)</span>}</td>
                <td data-l="E-mail">{u.email}{u.id in pendentes && <><br /><span className="pill crit peq" title={pendentes[u.id] ? `Último convite: ${new Date(pendentes[u.id]).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}>Convite pendente</span></>}</td>
                <td data-l="Perfil">
                  <select aria-label={`Perfil de ${u.email}`} value={u.papel} disabled={souEu} onChange={(e) => alterar(u, { papel: e.target.value })}>
                    {Object.entries(PAPEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </td>
                <td data-l="Empresa">
                  {u.papel === 'terceirizada' ? (
                    <select aria-label={`Empresa de ${u.email}`} value={u.empresa_id ?? ''} onChange={(e) => alterar(u, { empresa_id: e.target.value || null })}>
                      <option value="">Escolha…</option>
                      {empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                    </select>
                  ) : <span className="mut">Equipe interna</span>}
                </td>
                <td data-l="Acesso">
                  {souEu ? <span className="mut">Ativo</span> : (
                    <span className="acoes-usuario">
                      {u.id in pendentes && u.ativo && (() => {
                        const falta = pendentes[u.id] ? Math.ceil((new Date(pendentes[u.id]).getTime() + 5 * 60e3 - Date.now()) / 60e3) : 0
                        return <button className="sm" disabled={reenviando === u.id || falta > 0} title={falta > 0 ? `Aguarde ${falta} min para reenviar` : 'Envia um novo e-mail de convite'}
                          onClick={() => reenviar(u)}>{reenviando === u.id ? 'Enviando…' : 'Reenviar convite'}</button>
                      })()}
                      <button className="sm" onClick={() => alterar(u, { ativo: !u.ativo })}>{u.ativo ? 'Desativar' : 'Ativar'}</button>
                      <button className="sm perigo" onClick={() => remover(u)}>Remover</button>
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <Convite aberto={convidando} empresas={empresas} onFechar={() => setConvidando(false)}
        onEnviado={(email) => { setAviso(`Convite enviado para ${email}. A pessoa cria a senha pelo link do e-mail.`); carregar() }} />
    </>
  )
}

function Convite({ aberto, empresas, onFechar, onEnviado }) {
  const vazio = { nome: '', email: '', papel: 'operador', empresa_id: '' }
  const [form, setForm] = useState(vazio)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  useEffect(() => { if (aberto) { setForm(vazio); setErro('') } }, [aberto]) // eslint-disable-line react-hooks/exhaustive-deps

  const campo = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) })

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (form.papel === 'terceirizada' && !form.empresa_id) return setErro('Escolha a empresa contratada.')
    setEnviando(true)
    const { data, error } = await supabase.functions.invoke('convidar-usuario', {
      body: { ...form, empresa_id: form.papel === 'terceirizada' ? form.empresa_id : null },
    })
    setEnviando(false)
    if (error) {
      // A função devolve { erro } com status 4xx; o supabase-js entrega em error.context
      let msg = error.message
      try { msg = (await error.context.json()).erro || msg } catch { /* mantém a mensagem padrão */ }
      return setErro(msg)
    }
    if (data?.erro) return setErro(data.erro)
    onEnviado(form.email)
    onFechar()
  }

  return (
    <Dialogo aberto={aberto} onFechar={onFechar} titulo="Convidar usuário">
      <form onSubmit={enviar} className="form">
        <label>Nome<input type="text" required {...campo('nome')} /></label>
        <label>E-mail<input type="email" required {...campo('email')} /></label>
        <label>Perfil
          <select {...campo('papel')}>
            <option value="operador">Operador de documentos — registra e renova documentos, cadastra equipe e equipamentos</option>
            <option value="tecnico">Técnico de segurança — o mesmo do operador, mais matrizes e prazos</option>
            <option value="terceirizada">Contratada — só os documentos da própria empresa</option>
            <option value="admin">Administrador — tudo, inclusive usuários e Minha conta</option>
          </select>
        </label>
        {form.papel === 'terceirizada' && (
          <label>Empresa
            <select required {...campo('empresa_id')}>
              <option value="">Escolha…</option>
              {empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
          </label>
        )}
        {form.papel === 'terceirizada' && empresas.length === 0 && <p className="mut">Cadastre a contratada em Cadastros › Empresas antes de convidar.</p>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acts">
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button className="pri" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar convite'}</button>
        </div>
      </form>
    </Dialogo>
  )
}
