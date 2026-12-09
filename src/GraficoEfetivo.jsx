import { useMemo, useRef, useState } from 'react'

// Paleta categórica fixa (claro / escuro). A cor segue a obra, nunca a posição na lista.
const CORES = [
  ['#257de0', '#338ced'], ['#f47230', '#e76624'], ['#00b894', '#00a888'], ['#f2a600', '#d28e05'],
  ['#ee7fac', '#e24d8b'], ['#008a17', '#0aac23'], ['#6a4ce2', '#9887ef'], ['#ec4647', '#eb6263'],
]
const OUTRAS = ['#8a8780', '#8f8d87']
const cor = (c) => `light-dark(${c[0]}, ${c[1]})`
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// Quantos colaboradores ativos cada obra tinha no fim de cada mês (no mês atual: hoje).
export function calcularEfetivo(eventos, nMeses = 12) {
  const hoje = new Date()
  const meses = []
  for (let k = nMeses - 1; k >= 0; k--) {
    const ini = new Date(hoje.getFullYear(), hoje.getMonth() - k, 1)
    const fim = k === 0 ? hoje : new Date(ini.getFullYear(), ini.getMonth() + 1, 1)
    meses.push({ rotulo: `${MESES[ini.getMonth()]}/${String(ini.getFullYear()).slice(2)}`, fim: fim.getTime(), porObra: {} })
  }
  const porColab = new Map()
  for (const e of eventos) {
    if (!porColab.has(e.colaborador_id)) porColab.set(e.colaborador_id, [])
    porColab.get(e.colaborador_id).push({ ...e, t: new Date(e.em).getTime() })
  }
  for (const lista of porColab.values()) {
    lista.sort((a, b) => a.t - b.t)
    for (const m of meses) {
      let atual = null
      for (const e of lista) { if (e.t <= m.fim) atual = e; else break }
      if (atual?.ativo && atual.obra_id) m.porObra[atual.obra_id] = (m.porObra[atual.obra_id] ?? 0) + 1
    }
  }
  return meses
}

export default function GraficoEfetivo({ meses, obras, obraSel = 'todas' }) {
  const [foco, setFoco] = useState(null)
  const svgRef = useRef(null)

  const series = useMemo(() => {
    const comDados = obras.filter((o) => (obraSel === 'todas' || o.id === obraSel) && meses.some((m) => m.porObra[o.id]))
    const idx = (o) => obras.findIndex((x) => x.id === o.id) // índice estável da obra
    const principais = comDados.length > 8 ? comDados.slice(0, 7) : comDados
    const resto = comDados.length > 8 ? comDados.slice(7) : []
    const s = principais.map((o) => ({
      id: o.id, nome: o.nome, cor: cor(CORES[idx(o) % CORES.length]),
      valores: meses.map((m) => m.porObra[o.id] ?? 0),
    }))
    if (resto.length) s.push({
      id: 'outras', nome: `Outras ${resto.length} obras`, cor: cor(OUTRAS),
      valores: meses.map((m) => resto.reduce((a, o) => a + (m.porObra[o.id] ?? 0), 0)),
    })
    return s
  }, [meses, obras, obraSel])

  if (series.length === 0) return <p className="vazio">Nenhum colaborador ativo ligado a obras nos últimos 12 meses.</p>

  const L = 640, A = 240, m = { e: 34, d: series.length <= 4 ? 138 : 16, t: 12, b: 28 }
  const larg = L - m.e - m.d, alt = A - m.t - m.b
  const maximo = Math.max(1, ...series.flatMap((s) => s.valores))
  const passo = Math.max(1, Math.ceil(maximo / 4))
  const topo = passo * Math.ceil(maximo / passo)
  const x = (i) => m.e + (meses.length === 1 ? larg / 2 : (i * larg) / (meses.length - 1))
  const y = (v) => m.t + alt - (v / topo) * alt
  const marcas = []
  for (let v = 0; v <= topo; v += passo) marcas.push(v)

  // Rótulos diretos no fim das linhas (até 4 séries), afastados para não colidir.
  const fins = series.map((s) => ({ s, y: y(s.valores.at(-1)) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < fins.length; i++) if (fins[i].y - fins[i - 1].y < 14) fins[i].y = fins[i - 1].y + 14

  function mover(ev) {
    const r = svgRef.current.getBoundingClientRect()
    const px = ((ev.clientX - r.left) / r.width) * L
    let i = Math.round(((px - m.e) / larg) * (meses.length - 1))
    i = Math.min(meses.length - 1, Math.max(0, i))
    setFoco(i)
  }

  return (
    <div className="efetivo">
      {series.length > 1 && (
        <ul className="legenda">
          {series.map((s) => <li key={s.id}><i style={{ background: s.cor }} />{s.nome}</li>)}
        </ul>
      )}
      <div className="efetivo-area">
        <svg ref={svgRef} viewBox={`0 0 ${L} ${A}`} role="img"
          aria-label={`Colaboradores ativos por obra nos últimos ${meses.length} meses`}
          onPointerMove={mover} onPointerLeave={() => setFoco(null)}>
          {marcas.map((v) => (
            <g key={v}>
              <line x1={m.e} x2={L - m.d} y1={y(v)} y2={y(v)} className="grade" />
              <text x={m.e - 8} y={y(v)} className="eixo" textAnchor="end" dominantBaseline="middle">{v}</text>
            </g>
          ))}
          {meses.map((mm, i) => (i % 2 === (meses.length - 1) % 2) && (
            <text key={mm.rotulo} x={x(i)} y={A - 8} className="eixo" textAnchor="middle">{mm.rotulo}</text>
          ))}
          {foco !== null && <line x1={x(foco)} x2={x(foco)} y1={m.t} y2={m.t + alt} className="mira" />}
          {series.map((s) => (
            <g key={s.id}>
              <polyline fill="none" stroke={s.cor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
                points={s.valores.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
              {foco !== null && <circle cx={x(foco)} cy={y(s.valores[foco])} r="4.5" fill={s.cor} className="ponto" />}
            </g>
          ))}
          {series.length <= 4 && fins.map(({ s, y: yy }) => (
            <text key={s.id} x={L - m.d + 8} y={yy} className="rotulo" dominantBaseline="middle">
              {s.nome.length > 13 ? s.nome.slice(0, 12) + '…' : s.nome} · {s.valores.at(-1)}
            </text>
          ))}
        </svg>
        {foco !== null && (
          <div className={`dica ${x(foco) > L / 2 ? 'esq' : 'dir'}`} style={{ left: `${(x(foco) / L) * 100}%` }}>
            <b>{meses[foco].rotulo}</b>
            {series.map((s) => (
              <div key={s.id}><i style={{ background: s.cor }} />{s.nome}<span>{s.valores[foco]}</span></div>
            ))}
          </div>
        )}
      </div>
      <details className="tabela-dados">
        <summary>Ver em tabela</summary>
        <div className="scroll">
          <table>
            <thead><tr><th>Obra</th>{meses.map((mm) => <th key={mm.rotulo} className="c">{mm.rotulo}</th>)}</tr></thead>
            <tbody>{series.map((s) => (
              <tr key={s.id}><td>{s.nome}</td>{s.valores.map((v, i) => <td key={i} className="c">{v}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
