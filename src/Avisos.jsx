import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDados } from './dados'
import { useAuth } from './auth'
import { dataBR, quando } from './lib'

const ROTA = { empresa: '/cadastros/empresas', colaborador: '/cadastros/equipe', obra: '/cadastros/obras', equipamento: '/cadastros/equipamentos' }
const ALVO_TXT = { empresa: 'Empresa', colaborador: 'Colaborador', obra: 'Obra', equipamento: 'Equipamento' }

// Documento em alerta: vencido ou dentro do maior prazo de aviso do tipo
export function emAlerta(o) {
  if (o.situacao === 'venc') return true
  if (o.dias == null) return false
  const maior = Math.max(...[o.aviso1, o.aviso2, o.aviso3].filter((v) => v != null))
  return Number.isFinite(maior) && o.dias <= maior
}

// Sininho no topo: documentos vencidos ou que entraram no prazo de aviso
export default function Avisos() {
  const { obrigacoes } = useDados()
  const { perfil } = useAuth()
  const navegar = useNavigate()
  const ref = useRef(null)
  const itens = obrigacoes.filter(emAlerta).sort((a, b) => a.dias - b.dias)
  const vencidos = itens.filter((i) => i.situacao === 'venc').length

  function abrir(i) {
    if (ref.current) ref.current.open = false
    const destino = perfil.papel === 'terceirizada' && i.alvo === 'empresa' ? '/documentos' : ROTA[i.alvo]
    navegar(destino)
  }

  return (
    <details className="sino" ref={ref}>
      <summary aria-label={`Avisos de vencimento: ${itens.length}`} title="Avisos de vencimento">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3a1.5 1.5 0 0 0-3 0v1.16A7 7 0 0 0 5 11v5l-2 2v1h18v-1Z" /></svg>
        {itens.length > 0 && <span className={`sino-num${vencidos ? ' venc' : ''}`}>{itens.length > 99 ? '99+' : itens.length}</span>}
      </summary>
      <div className="sino-painel" role="dialog" aria-label="Avisos de vencimento">
        <p className="sino-titulo"><b>Avisos de vencimento</b>{itens.length > 0 && <span className="mut peq"> · {vencidos} vencido{vencidos === 1 ? '' : 's'}, {itens.length - vencidos} perto de vencer</span>}</p>
        {itens.length === 0 ? <p className="mut peq">Nenhum documento vencido ou no prazo de aviso.</p> : (
          <ul>
            {itens.slice(0, 30).map((i) => (
              <li key={`${i.tipo_id}-${i.ref_id}`}>
                <button type="button" onClick={() => abrir(i)}>
                  <span><b>{i.tipo_nome}</b><br /><span className="mut peq">{ALVO_TXT[i.alvo]}: {i.ref_nome}</span></span>
                  <span className={`peq ${i.situacao === 'venc' ? 'venc' : i.situacao}`}>{i.situacao === 'venc' ? `venceu ${quando(i.dias)}` : `vence ${quando(i.dias)}`}<br /><span className="mut">{dataBR(i.vencimento)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {itens.length > 30 && <p className="mut peq">Mostrando os 30 mais urgentes de {itens.length}.</p>}
      </div>
    </details>
  )
}
