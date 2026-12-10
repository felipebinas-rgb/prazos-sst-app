import { useEffect, useMemo, useState } from 'react'
import { IconFileSpreadsheet } from '@tabler/icons-react'
import { supabase } from '../supabase'
import { buscarTudo } from '../dados'
import { baixarCSV, hojeISO, traduzErro } from '../lib'
import { diasAtras } from './Historico'

// Registro de acessos (quem entrou, quando, de qual IP e navegador). Só o administrador vê a conta toda.
// Guardado por 12 meses (Marco Civil da Internet exige pelo menos 6).

function navegadorLegivel(ua) {
  if (!ua) return '—'
  const so = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Outro'
  return so ? `${nav} · ${so}` : nav
}

export default function Acessos() {
  const [de, setDe] = useState(diasAtras(30))
  const [ate, setAte] = useState(hojeISO())
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState('')
  const [usuario, setUsuario] = useState('')

  useEffect(() => {
    let vivo = true
    setLista(null); setErro('')
    const fim = new Date(`${ate}T00:00:00`); fim.setDate(fim.getDate() + 1)
    buscarTudo(() => supabase.from('acessos')
      .select('id, quando, email, ip, navegador')
      .gte('quando', new Date(`${de}T00:00:00`).toISOString()).lt('quando', fim.toISOString())
      .order('quando', { ascending: false }).order('id', { ascending: false }))
      .then(({ data, error }) => {
        if (!vivo) return
        if (error) setErro(traduzErro(error))
        setLista(data ?? [])
      })
    return () => { vivo = false }
  }, [de, ate])

  const emails = useMemo(() => [...new Set((lista ?? []).map((a) => a.email))].sort(), [lista])
  const itens = useMemo(() => (lista ?? []).filter((a) => !usuario || a.email === usuario), [lista, usuario])
  const quando = (q) => new Date(q).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

  function baixar() {
    baixarCSV(`acessos-${de}-a-${ate}.csv`, [
      ['Data e hora', 'Usuário', 'IP', 'Navegador', 'Identificação completa do navegador'],
      ...itens.map((a) => [quando(a.quando), a.email, a.ip ?? '', navegadorLegivel(a.navegador), a.navegador ?? '']),
    ])
  }

  return (
    <>
      <h2>Registro de acessos</h2>
      <p className="sub">Cada entrada no sistema, com data, hora, IP e navegador. Guardado por 12 meses; ninguém edita nem apaga.</p>
      <div className="tools">
        <label className="linha-painel">De <input type="date" value={de} max={ate} onChange={(e) => e.target.value && setDe(e.target.value)} /></label>
        <label className="linha-painel">Até <input type="date" value={ate} min={de} onChange={(e) => e.target.value && setAte(e.target.value)} /></label>
        <select aria-label="Usuário" value={usuario} onChange={(e) => setUsuario(e.target.value)}>
          <option value="">Todos os usuários</option>
          {emails.map((u) => <option key={u}>{u}</option>)}
        </select>
        <button onClick={baixar} disabled={!itens.length}><IconFileSpreadsheet size={18} stroke={1.75} aria-hidden="true" /> Baixar planilha</button>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {lista === null ? <p className="mut">Carregando…</p> : itens.length === 0 ? (
        <p className="vazio card">Nenhum acesso nesse período.</p>
      ) : (
        <>
          <p className="mut peq">{itens.length} {itens.length === 1 ? 'acesso' : 'acessos'}</p>
          <table className="stack hist-tab">
            <thead><tr><th>Data e hora</th><th>Usuário</th><th>IP</th><th>Navegador</th></tr></thead>
            <tbody>
              {itens.map((a) => (
                <tr key={a.id}>
                  <td data-l="Data e hora">{quando(a.quando)}</td>
                  <td data-l="Usuário">{a.email}</td>
                  <td data-l="IP">{a.ip ?? '—'}</td>
                  <td data-l="Navegador" title={a.navegador ?? ''}>{navegadorLegivel(a.navegador)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}
