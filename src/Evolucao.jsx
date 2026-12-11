import { useState } from 'react'
import { IconTrendingUp, IconTrendingDown, IconMinus } from '@tabler/icons-react'

// Linha fina com o % de documentos em dia por dia (últimos 90 dias), com dica ao passar o mouse.
// serie: [{ dia: 'AAAA-MM-DD', pct: 0..100 }] em ordem de data.
const L = 240, A = 56, M = 4
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

export default function Evolucao({ serie }) {
  const [foco, setFoco] = useState(null)
  if (!serie.length) return null
  if (serie.length < 2)
    return <p className="evolucao-vazia mut peq">Evolução: o acompanhamento diário começou em {dm(serie[0].dia)}.</p>

  const min = Math.min(...serie.map((p) => p.pct)), max = Math.max(...serie.map((p) => p.pct))
  const lo = Math.max(0, Math.min(min - 5, max - 20)), hi = Math.min(100, Math.max(max + 5, lo + 20))
  const x = (i) => M + (i * (L - 2 * M)) / (serie.length - 1)
  const y = (v) => A - M - ((v - lo) * (A - 2 * M)) / (hi - lo)
  const d = serie.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ')

  // Comparação com 30 dias atrás (ou com o primeiro dia disponível)
  const ultimo = serie[serie.length - 1]
  const limite = new Date(`${ultimo.dia}T12:00:00`); limite.setDate(limite.getDate() - 30)
  const base = serie.find((p) => new Date(`${p.dia}T12:00:00`) >= limite) ?? serie[0]
  const delta = ultimo.pct - base.pct
  const dias = Math.round((new Date(`${ultimo.dia}T12:00:00`) - new Date(`${base.dia}T12:00:00`)) / 864e5)
  const Seta = delta > 0 ? IconTrendingUp : delta < 0 ? IconTrendingDown : IconMinus
  const texto = delta === 0 ? `estável em ${dias} dias` : `${delta > 0 ? '+' : ''}${delta} ${Math.abs(delta) === 1 ? 'ponto' : 'pontos'} em ${dias} dias`

  const mover = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.round((((e.clientX - r.left) / r.width) * L - M) / ((L - 2 * M) / (serie.length - 1)))
    setFoco(Math.max(0, Math.min(serie.length - 1, i)))
  }
  const p = foco != null ? serie[foco] : null
  const resumo = `Documentos em dia: ${base.pct}% em ${dm(base.dia)} e ${ultimo.pct}% em ${dm(ultimo.dia)}.`

  return (
    <div className="evolucao">
      <div className="evolucao-graf">
        <svg viewBox={`0 0 ${L} ${A}`} width={L} height={A} role="img" aria-label={resumo}
          onMouseMove={mover} onMouseLeave={() => setFoco(null)}>
          <title>{resumo}</title>
          <path d={d} fill="none" stroke="var(--azul)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {p && <line x1={x(foco)} x2={x(foco)} y1={M} y2={A - M} stroke="var(--line)" strokeWidth="1" />}
          <circle cx={x(p ? foco : serie.length - 1)} cy={y((p ?? ultimo).pct)} r="4" fill="var(--azul)" stroke="var(--panel)" strokeWidth="2" />
        </svg>
        {p && <span className="evolucao-dica" style={{ left: `${(x(foco) / L) * 100}%` }}>{dm(p.dia)}: <b>{p.pct}%</b></span>}
      </div>
      <span className="evolucao-txt"><Seta size={16} stroke={2} aria-hidden="true" /> {texto}</span>
    </div>
  )
}
