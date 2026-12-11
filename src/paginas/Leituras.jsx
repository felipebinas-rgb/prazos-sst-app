import { useEffect, useMemo, useState } from 'react'
import { IconFileSpreadsheet } from '@tabler/icons-react'
import { supabase } from '../supabase'
import { buscarTudo, useDados } from '../dados'
import { baixarCSV, hojeISO, traduzErro } from '../lib'
import { diasAtras } from './Historico'

// Leituras do crachá (QR code): quem passou, quando e se estava liberado. Guardadas 12 meses.
export default function Leituras() {
  const { obras } = useDados()
  const [de, setDe] = useState(diasAtras(7))
  const [ate, setAte] = useState(hojeISO())
  const [resultado, setResultado] = useState('')
  const [obra, setObra] = useState('')
  const [busca, setBusca] = useState('')
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let vivo = true
    setLista(null); setErro('')
    const fim = new Date(`${ate}T00:00:00`); fim.setDate(fim.getDate() + 1)
    buscarTudo(() => supabase.from('leituras_cracha')
      .select('id, quando, nome, resultado, obra_id, lido_por_nome, empresas(nome)')
      .gte('quando', new Date(`${de}T00:00:00`).toISOString()).lt('quando', fim.toISOString())
      .order('quando', { ascending: false }).order('id', { ascending: false }))
      .then(({ data, error }) => {
        if (!vivo) return
        if (error) setErro(traduzErro(error))
        setLista(data ?? [])
      })
    return () => { vivo = false }
  }, [de, ate])

  const nomeObra = (id) => obras.find((o) => o.id === id)?.nome ?? '—'
  const itens = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return (lista ?? []).filter((l) => (!resultado || l.resultado === resultado) && (!obra || l.obra_id === obra) && (!b || l.nome.toLowerCase().includes(b)))
  }, [lista, resultado, obra, busca])
  const impedidos = itens.filter((l) => l.resultado === 'impedido').length
  const quando = (q) => new Date(q).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

  function baixar() {
    baixarCSV(`leituras-cracha-${de}-a-${ate}.csv`, [
      ['Data e hora', 'Colaborador', 'Empresa', 'Obra', 'Resultado', 'Lido por'],
      ...itens.map((l) => [quando(l.quando), l.nome, l.empresas?.nome ?? '', nomeObra(l.obra_id), l.resultado === 'liberado' ? 'Liberado' : 'Impedido', l.lido_por_nome ?? 'Sem login (portaria)']),
    ])
  }

  return (
    <>
      <h2>Leituras do crachá</h2>
      <p className="sub">Cada leitura do QR code: quem passou, quando e se estava liberado ou impedido. Guardadas por 12 meses; ninguém edita nem apaga.</p>
      <div className="tools">
        <label className="linha-painel">De <input type="date" value={de} max={ate} onChange={(e) => e.target.value && setDe(e.target.value)} /></label>
        <label className="linha-painel">Até <input type="date" value={ate} min={de} onChange={(e) => e.target.value && setAte(e.target.value)} /></label>
        <select aria-label="Resultado" value={resultado} onChange={(e) => setResultado(e.target.value)}>
          <option value="">Liberados e impedidos</option><option value="liberado">Só liberados</option><option value="impedido">Só impedidos</option>
        </select>
        <select aria-label="Obra" value={obra} onChange={(e) => setObra(e.target.value)}>
          <option value="">Todas as obras</option>
          {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </select>
        <input type="search" placeholder="Buscar colaborador" aria-label="Buscar colaborador" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <button onClick={baixar} disabled={!itens.length}><IconFileSpreadsheet size={18} stroke={1.75} aria-hidden="true" /> Baixar planilha</button>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {lista === null ? <p className="mut">Carregando…</p> : itens.length === 0 ? (
        <p className="vazio card">Nenhuma leitura nesse período.</p>
      ) : (
        <>
          <p className="mut peq">{itens.length} {itens.length === 1 ? 'leitura' : 'leituras'}{impedidos ? ` · ${impedidos} ${impedidos === 1 ? 'impedido' : 'impedidos'}` : ''}</p>
          <table className="stack hist-tab">
            <thead><tr><th>Data e hora</th><th>Colaborador</th><th>Empresa</th><th>Obra</th><th>Resultado</th><th>Lido por</th></tr></thead>
            <tbody>
              {itens.map((l) => (
                <tr key={l.id}>
                  <td data-l="Data e hora">{quando(l.quando)}</td>
                  <td data-l="Colaborador"><b>{l.nome}</b></td>
                  <td data-l="Empresa">{l.empresas?.nome ?? '—'}</td>
                  <td data-l="Obra">{nomeObra(l.obra_id)}</td>
                  <td data-l="Resultado"><span className={`pill ${l.resultado === 'liberado' ? 'ok' : 'venc'}`}>{l.resultado === 'liberado' ? 'Liberado' : 'Impedido'}</span></td>
                  <td data-l="Lido por">{l.lido_por_nome ?? <span className="mut">sem login (portaria)</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}
