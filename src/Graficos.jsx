import { useMemo, useState } from 'react'

// Gráficos do Painel. Cores validadas para daltonismo (claro e escuro); a ordem
// Vencido · Sem registro · Vence em até 30 dias · Em dia evita vermelho ao lado de laranja.
export const CATS = [
  { k: 'venc', rot: 'Vencido', cor: 'var(--g-venc)' },
  { k: 'pend', rot: 'Sem registro', cor: 'var(--g-pend)' },
  { k: 'crit', rot: 'Vence em até 30 dias', cor: 'var(--g-crit)' },
  { k: 'emdia', rot: 'Em dia', cor: 'var(--g-ok)' },
]
export const catDe = (i) => (['venc', 'pend', 'crit'].includes(i.situacao) ? i.situacao : 'emdia')
const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0)
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function Legenda({ cont, total }) {
  return (
    <ul className="g-legenda">
      {CATS.map((c) => (
        <li key={c.k}><span className="g-chip" style={{ background: c.cor }} aria-hidden="true" />{c.rot}<b>{cont[c.k]}</b><span className="mut">{pct(cont[c.k], total)}%</span></li>
      ))}
    </ul>
  )
}

// 1) Situação dos documentos (rosca)
export function GraficoSituacao({ itens, onAbrir }) {
  const [foco, setFoco] = useState(null)
  const cont = useMemo(() => Object.fromEntries(CATS.map((c) => [c.k, itens.filter((i) => catDe(i) === c.k).length])), [itens])
  const total = itens.length
  const R = 70, L = 26, C = 2 * Math.PI * R, GAP = total > 1 ? 2 : 0
  let acum = 0
  const arcos = CATS.map((c) => {
    const tam = total ? (cont[c.k] / total) * C : 0
    const a = { ...c, ini: acum, tam }
    acum += tam
    return a
  }).filter((a) => a.tam > 0)
  const f = foco && CATS.find((c) => c.k === foco)
  return (
    <div className="g-rosca">
      <svg viewBox="0 0 180 180" width="180" height="180" role="img" aria-label={`Situação dos ${total} documentos: ${CATS.map((c) => `${c.rot} ${cont[c.k]}`).join(', ')}`}>
        <circle cx="90" cy="90" r={R} fill="none" stroke="var(--line)" strokeWidth={L} />
        {arcos.map((a) => (
          <circle key={a.k} cx="90" cy="90" r={R} fill="none" stroke={a.cor} strokeWidth={foco === a.k ? L + 6 : L}
            strokeDasharray={`${Math.max(a.tam - GAP, 0.5)} ${C}`} strokeDashoffset={-a.ini} transform="rotate(-90 90 90)"
            style={{ cursor: 'pointer', transition: 'stroke-width .12s' }}
            onMouseEnter={() => setFoco(a.k)} onMouseLeave={() => setFoco(null)}
            onClick={() => onAbrir(a.rot, itens.filter((i) => catDe(i) === a.k))}>
            <title>{`${a.rot}: ${cont[a.k]} (${pct(cont[a.k], total)}%)`}</title>
          </circle>
        ))}
        <text x="90" y="86" textAnchor="middle" className="g-centro-n">{f ? cont[f.k] : total}</text>
        <text x="90" y="106" textAnchor="middle" className="g-centro-t">{f ? f.rot.toLowerCase() : 'documentos'}</text>
      </svg>
      <Legenda cont={cont} total={total} />
    </div>
  )
}

// 2) Vencimentos nos próximos 6 meses (barras por mês)
export function GraficoMeses({ itens, onAbrir }) {
  const [foco, setFoco] = useState(null)
  const hoje = new Date()
  const meses = Array.from({ length: 6 }, (_, k) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + k, 1)
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const lista = itens.filter((i) => i.vencimento && i.vencimento.slice(0, 7) === chave)
    return { chave, rot: MESES[d.getMonth()], ano: d.getFullYear(), lista }
  })
  const max = Math.max(1, ...meses.map((m) => m.lista.length))
  const W = 300, H = 170, base = 140, topo = 18, bw = 30, passo = W / 6
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="g-meses" role="img" aria-label={`Vencimentos por mês: ${meses.map((m) => `${m.rot} ${m.lista.length}`).join(', ')}`}>
      <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} stroke="var(--line)" />
      {meses.map((m, k) => {
        const h = Math.round(((base - topo) * m.lista.length) / max)
        const x = k * passo + (passo - bw) / 2
        return (
          <g key={m.chave} style={{ cursor: m.lista.length ? 'pointer' : 'default' }}
            onMouseEnter={() => setFoco(k)} onMouseLeave={() => setFoco(null)}
            onClick={() => m.lista.length && onAbrir(`Vencem em ${m.rot}/${m.ano}`, m.lista)}>
            <rect x={k * passo} y="0" width={passo} height={H} fill="transparent" />
            {h > 0 && <path d={`M${x},${base} V${base - h + 4} Q${x},${base - h} ${x + 4},${base - h} H${x + bw - 4} Q${x + bw},${base - h} ${x + bw},${base - h + 4} V${base} Z`}
              fill="var(--azul)" opacity={foco === null || foco === k ? 1 : 0.55} />}
            <text x={x + bw / 2} y={base - h - 5} textAnchor="middle" className="g-valor">{m.lista.length}</text>
            <text x={x + bw / 2} y={base + 18} textAnchor="middle" className="g-eixo">{m.rot}</text>
            <title>{`${m.rot}/${m.ano}: ${m.lista.length} ${m.lista.length === 1 ? 'documento vence' : 'documentos vencem'}`}</title>
          </g>
        )
      })}
    </svg>
  )
}

// 3) Regularidade por tipo de documento (barras deitadas empilhadas)
export function GraficoTipos({ itens, onAbrir, limite = 10 }) {
  const [todos, setTodos] = useState(false)
  const linhas = useMemo(() => {
    const m = new Map()
    for (const i of itens) {
      const l = m.get(i.tipo_id) ?? { id: i.tipo_id, nome: i.tipo_nome, lista: [], c: { venc: 0, pend: 0, crit: 0, emdia: 0 } }
      l.lista.push(i); l.c[catDe(i)]++; m.set(i.tipo_id, l)
    }
    return [...m.values()].sort((a, b) => (b.c.venc + b.c.pend + b.c.crit) - (a.c.venc + a.c.pend + a.c.crit) || a.nome.localeCompare(b.nome))
  }, [itens])
  const max = Math.max(1, ...linhas.map((l) => l.lista.length))
  const vis = todos ? linhas : linhas.slice(0, limite)
  return (
    <div className="g-tipos">
      {vis.map((l) => (
        <button key={l.id} type="button" className="g-tipo" onClick={() => onAbrir(l.nome, l.lista)}
          title={`${l.nome}: ${CATS.map((c) => `${c.rot.toLowerCase()} ${l.c[c.k]}`).join(' · ')}`}>
          <span className="g-tipo-nome">{l.nome}</span>
          <span className="g-tipo-barra" style={{ width: `${(l.lista.length / max) * 100}%` }}>
            {CATS.map((c) => l.c[c.k] > 0 && <span key={c.k} style={{ flex: l.c[c.k], background: c.cor }} />)}
          </span>
          <span className="g-tipo-n">{l.c.emdia}/{l.lista.length}</span>
        </button>
      ))}
      {linhas.length > limite && <button type="button" className="link g-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Mostrar todos (${linhas.length})`}</button>}
      <ul className="g-legenda g-legenda-linha">
        {CATS.map((c) => <li key={c.k}><span className="g-chip" style={{ background: c.cor }} aria-hidden="true" />{c.rot}</li>)}
        <li className="mut">Número = em dia / total</li>
      </ul>
    </div>
  )
}
