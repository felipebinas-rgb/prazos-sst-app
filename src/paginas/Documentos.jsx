import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDados } from '../dados'
import { Analise, Pill, RegistroDialogo, abrirAnexo } from '../componentes'
import { ALVO, ORDEM, SITUACAO, dataBR, mesesTxt, quando } from '../lib'

export default function Documentos() {
  const { obrigacoes, carregando, naObra, nomeObra, recarregar } = useDados()
  const [params, setParams] = useSearchParams()
  const [editando, setEditando] = useState(null)
  const q = params.get('q') ?? ''
  const fs = params.get('situacao') ?? ''
  const fa = params.get('alvo') ?? ''

  const mudar = (chave, valor) => {
    const p = new URLSearchParams(params)
    if (valor) p.set(chave, valor)
    else p.delete(chave)
    setParams(p, { replace: true })
  }

  const itens = useMemo(() => {
    const s = q.toLowerCase()
    return obrigacoes
      .filter(naObra)
      .filter((i) => !fs || i.situacao === fs)
      .filter((i) => !fa || i.alvo === fa)
      .filter((i) => !s || `${i.tipo_nome} ${i.ref_nome} ${i.base_legal}`.toLowerCase().includes(s))
      .sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao] || (a.dias ?? 0) - (b.dias ?? 0))
  }, [obrigacoes, naObra, q, fs, fa])

  if (carregando) return <p className="mut">Carregando…</p>

  return (
    <>
      <h2>Documentos e certificados</h2>
      <p className="sub">Toda obrigação gerada pela matriz, por colaborador, obra, equipamento, sua empresa e contratadas.</p>
      <div className="tools">
        <input type="search" placeholder="Buscar documento, pessoa, equipamento ou NR" aria-label="Buscar" value={q} onChange={(e) => mudar('q', e.target.value)} />
        <select aria-label="Situação" value={fs} onChange={(e) => mudar('situacao', e.target.value)}>
          <option value="">Todas as situações</option>
          {Object.entries(SITUACAO).filter(([k]) => k !== 'na').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Vínculo" value={fa} onChange={(e) => mudar('alvo', e.target.value)}>
          <option value="">Todos os vínculos</option>
          {Object.entries(ALVO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {itens.length === 0 ? (
        <p className="vazio card">Nenhum documento com esses filtros.</p>
      ) : (
        <table className="stack">
          <thead>
            <tr><th>Documento</th><th>Vinculado a</th><th>Obra</th><th>Emissão</th><th>Vencimento</th><th>Situação</th><th></th></tr>
          </thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.tipo_id + i.ref_id}>
                <td data-l="Documento"><b>{i.tipo_nome}</b><br /><span className="mut peq">{i.base_legal} · a cada {mesesTxt(i.meses)}</span></td>
                <td data-l="Vinculado a">{i.ref_nome}</td>
                <td data-l="Obra">{nomeObra(i)}</td>
                <td data-l="Emissão">{dataBR(i.emissao)}</td>
                <td data-l="Vencimento">{dataBR(i.vencimento)}{i.registro_id && <><br /><span className="mut peq">{quando(i.dias)}</span></>}</td>
                <td data-l="Situação"><Pill s={i.situacao} /><Analise i={i} /></td>
                <td data-l="">
                  <div className="acoes">
                    {i.anexo_path && <button className="sm" onClick={() => abrirAnexo(i.anexo_path)}>Anexo</button>}
                    <button className="sm" onClick={() => setEditando(i)}>{i.situacao === 'pend' ? 'Registrar' : 'Renovar'}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <RegistroDialogo item={editando} onFechar={() => setEditando(null)} onSalvo={recarregar} />
    </>
  )
}
