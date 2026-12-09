import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDados } from '../dados'
import { RegistroDialogo } from '../componentes'
import { dataBR, diaMes, hojeISO, quando } from '../lib'

export default function Painel() {
  const { obrigacoes, obras, carregando, naObra, nomeObra, recarregar, obraSel } = useDados()
  const [editando, setEditando] = useState(null)

  const itens = useMemo(() => obrigacoes.filter(naObra), [obrigacoes, naObra])
  const conta = (k) => itens.filter((i) => i.situacao === k).length
  const emDia = (lista) => (lista.length ? Math.round((lista.filter((i) => !['venc', 'pend'].includes(i.situacao)).length / lista.length) * 100) : 100)
  const fila = itens.filter((i) => i.registro_id && i.dias <= 90).sort((a, b) => a.dias - b.dias).slice(0, 15)
  const pend = itens.filter((i) => i.situacao === 'pend')
  const porObra = obras
    .filter((o) => obraSel === 'todas' || o.id === obraSel)
    .map((o) => ({ o, p: emDia(obrigacoes.filter((i) => i.obra_id === o.id)) }))

  if (carregando) return <p className="mut">Carregando…</p>

  return (
    <>
      <h2>{emDia(itens)}% dos documentos em dia</h2>
      <p className="sub">{itens.length} obrigações monitoradas · situação em {dataBR(hojeISO())}</p>

      <div className="kpis">
        <div className="kpi r"><div className="num">{conta('venc')}</div><small>Vencidos</small></div>
        <div className="kpi o"><div className="num">{conta('crit')}</div><small>Vencem em até 30 dias</small></div>
        <div className="kpi"><div className="num">{conta('aten')}</div><small>Vencem em 31 a 90 dias</small></div>
        <div className="kpi p"><div className="num">{conta('pend')}</div><small>Sem registro</small></div>
        <div className="kpi g"><div className="num">{conta('ok')}</div><small>Vigentes</small></div>
      </div>

      <div className="grid">
        <section className="card">
          <h3>Fila de vencimentos · próximos 90 dias</h3>
          {fila.length === 0 && <p className="vazio">Nada vence nos próximos 90 dias.</p>}
          {fila.map((i) => (
            <div className="row" key={i.tipo_id + i.ref_id}>
              <div className={`big ${i.situacao}`}>{diaMes(i.vencimento)}<small>{quando(i.dias)}</small></div>
              <div><b>{i.tipo_nome}</b><span>{i.ref_nome} · {nomeObra(i)}</span></div>
              <button className="sm" onClick={() => setEditando(i)}>Renovar</button>
            </div>
          ))}
        </section>

        <div className="coluna">
          {porObra.length > 0 && (
            <section className="card">
              <h3>Conformidade por obra</h3>
              {porObra.map(({ o, p }) => (
                <div key={o.id}>
                  <b>{o.nome}</b> <span className="num dir">{p}%</span>
                  <div className="bar"><i style={{ width: `${p}%` }} /></div>
                </div>
              ))}
            </section>
          )}
          <section className="card">
            <h3>Sem registro ({pend.length})</h3>
            {pend.length === 0 && <p className="vazio">Tudo registrado.</p>}
            {pend.slice(0, 8).map((i) => (
              <div className="row duas" key={i.tipo_id + i.ref_id}>
                <div><b>{i.tipo_nome}</b><span>{i.ref_nome}</span></div>
                <button className="sm" onClick={() => setEditando(i)}>Registrar</button>
              </div>
            ))}
            {pend.length > 8 && <p><Link to="/documentos?situacao=pend">Ver todos</Link></p>}
          </section>
        </div>
      </div>

      <RegistroDialogo item={editando} onFechar={() => setEditando(null)} onSalvo={recarregar} />
    </>
  )
}
