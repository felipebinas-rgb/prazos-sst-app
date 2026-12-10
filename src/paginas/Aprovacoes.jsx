import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { Dialogo, abrirAnexo } from '../componentes'
import { ALVO, dataBR, mesesTxt, somarMeses, traduzErro } from '../lib'

// Fila de documentos enviados pelas contratadas aguardando análise (admin e técnico).
// Enquanto não aprovado, o documento não conta: a situação vem do último registro aprovado.
export default function Aprovacoes() {
  const { obrigacoesTodas, recarregar } = useDados()
  const [fila, setFila] = useState(null)
  const [empresas, setEmpresas] = useState([])
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(null)
  const [reprovando, setReprovando] = useState(null)

  const carregar = useCallback(async () => {
    const [r, e] = await Promise.all([
      supabase.from('registros')
        .select('id, tipo_id, alvo, ref_id, empresa_id, emissao, vencimento, responsavel, observacao, anexo_path, criado_em')
        .eq('status', 'pendente').order('criado_em'),
      supabase.from('empresas').select('id, nome'),
    ])
    if (r.error) setErro(traduzErro(r.error))
    setFila(r.data ?? []); setEmpresas(e.data ?? [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const info = useMemo(() => new Map(obrigacoesTodas.map((o) => [o.tipo_id + o.ref_id, o])), [obrigacoesTodas])

  async function aprovar(r) {
    setErro(''); setAviso(''); setOcupado(r.id)
    const { error } = await supabase.rpc('analisar_registro', { p_id: r.id, p_aprovar: true })
    setOcupado(null)
    if (error) return setErro(traduzErro(error))
    setAviso('Documento aprovado.')
    await carregar(); recarregar()
  }

  async function reprovar(r, motivo) {
    const { error } = await supabase.rpc('analisar_registro', { p_id: r.id, p_aprovar: false, p_motivo: motivo })
    if (error) return traduzErro(error)
    const env = await supabase.functions.invoke('avisar-reprovacao', { body: { registro_id: r.id } })
    setAviso(env.error || !env.data?.emails
      ? 'Documento reprovado. Não foi possível avisar a contratada por e-mail; ela vê o motivo no app.'
      : `Documento reprovado. A contratada foi avisada por e-mail (${env.data.emails}).`)
    setReprovando(null)
    await carregar(); recarregar()
    return null
  }

  if (fila === null) return <p className="mut">Carregando…</p>

  return (
    <>
      <h2>Aprovações</h2>
      <p className="sub">Documentos enviados pelas contratadas. Só passam a contar depois de aprovados; ao reprovar, a contratada recebe o motivo por e-mail.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {aviso && <p className="ok" role="status">{aviso}</p>}
      {fila.length === 0 ? <p className="vazio card">Nenhum documento aguardando aprovação.</p> : (
        <table className="stack">
          <thead><tr><th>Documento</th><th>Vinculado a</th><th>Empresa</th><th>Emissão</th><th>Vencimento</th><th>Enviado em</th><th></th></tr></thead>
          <tbody>
            {fila.map((r) => {
              const o = info.get(r.tipo_id + r.ref_id)
              const esperado = o?.meses ? somarMeses(r.emissao, o.meses) : null
              return (
                <tr key={r.id}>
                  <td data-l="Documento"><b>{o?.tipo_nome ?? r.tipo_id}</b>{o && <><br /><span className="mut peq">{o.base_legal} · a cada {mesesTxt(o.meses)}</span></>}</td>
                  <td data-l="Vinculado a">{o?.ref_nome ?? '—'}<br /><span className="mut peq">{ALVO[r.alvo]}</span></td>
                  <td data-l="Empresa">{empresas.find((e) => e.id === r.empresa_id)?.nome ?? '—'}</td>
                  <td data-l="Emissão">{dataBR(r.emissao)}</td>
                  <td data-l="Vencimento">
                    {dataBR(r.vencimento)}
                    {esperado && r.vencimento > esperado && <><br /><span className="crit peq" title="Maior que a periodicidade definida na matriz">⚠ periodicidade daria {dataBR(esperado)}</span></>}
                  </td>
                  <td data-l="Enviado em">{new Date(r.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                    {r.responsavel && <><br /><span className="mut peq">{r.responsavel}</span></>}
                    {r.observacao && <><br /><span className="mut peq">“{r.observacao}”</span></>}
                  </td>
                  <td data-l="">
                    <div className="acoes">
                      {r.anexo_path ? <button className="sm" onClick={() => abrirAnexo(r.anexo_path)}>Ver anexo</button> : <span className="mut peq">sem anexo</span>}
                      <button className="sm pri" disabled={ocupado === r.id} onClick={() => aprovar(r)}>Aprovar</button>
                      <button className="sm perigo" disabled={ocupado === r.id} onClick={() => setReprovando({ r, o })}>Reprovar</button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <Reprovar alvo={reprovando} onFechar={() => setReprovando(null)} onConfirmar={reprovar} />
    </>
  )
}

function Reprovar({ alvo, onFechar, onConfirmar }) {
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { setMotivo(''); setErro('') }, [alvo])
  async function enviar(e) {
    e.preventDefault()
    if (!motivo.trim()) return setErro('Informe o motivo.')
    setSalvando(true)
    const falha = await onConfirmar(alvo.r, motivo.trim())
    setSalvando(false)
    if (falha) setErro(falha)
  }
  return (
    <Dialogo aberto={Boolean(alvo)} onFechar={onFechar} titulo="Reprovar documento">
      {alvo && (
        <form className="form" onSubmit={enviar}>
          <p><b>{alvo.o?.tipo_nome}</b> · {alvo.o?.ref_nome}</p>
          <label>Motivo (a contratada recebe por e-mail)
            <textarea rows={3} required value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: anexo ilegível; certificado de outra pessoa; data de emissão diferente do documento" />
          </label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acts">
            <button type="button" onClick={onFechar}>Cancelar</button>
            <button className="perigo-pri" disabled={salvando}>{salvando ? 'Reprovando…' : 'Reprovar'}</button>
          </div>
        </form>
      )}
    </Dialogo>
  )
}
