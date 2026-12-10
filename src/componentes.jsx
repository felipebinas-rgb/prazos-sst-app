import { prepararAnexo, ACEITA_ANEXO, limiteDoAlvo } from './anexo'
import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'
import { useDados } from './dados'
import { SITUACAO, ORDEM, hojeISO, somarMeses, mesesTxt, traduzErro, dataBR, quando } from './lib'

export const Pill = ({ s, children }) => <span className={`pill ${s}`}>{children ?? SITUACAO[s]}</span>

export function Dialogo({ aberto, onFechar, titulo, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])
  return (
    <dialog ref={ref} onClose={onFechar} onCancel={onFechar}>
      {aberto && (
        <div className="dlg">
          <h3>{titulo}</h3>
          {children}
        </div>
      )}
    </dialog>
  )
}

// Registrar / renovar um documento, com anexo opcional
export function RegistroDialogo({ item, onFechar, onSalvo }) {
  const { perfil } = useAuth()
  const hoje = hojeISO()
  const [emissao, setEmissao] = useState(hoje)
  const [vencimento, setVencimento] = useState(item ? somarMeses(hoje, item.meses) : hoje)
  const [responsavel, setResponsavel] = useState(perfil?.nome ?? '')
  const [observacao, setObservacao] = useState('')
  const [arquivo, setArquivo] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!item) return
    setEmissao(hoje)
    setVencimento(somarMeses(hoje, item.meses))
    setObservacao('')
    setArquivo(null)
    setErro('')
  }, [item, hoje])

  if (!item) return null

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    if (vencimento < emissao) return setErro('O vencimento não pode ser antes da emissão.')
    setSalvando(true)
    let anexo_path = null
    if (arquivo) {
      let pronto
      try { pronto = await prepararAnexo(arquivo, limiteDoAlvo(item.alvo)) } catch (x) { setSalvando(false); return setErro(x.message || 'Não foi possível ler o anexo.') }
      const pasta = item.empresa_id ?? perfil.empresa_id ?? 'interno'
      const ext = pronto.extensao
      // <conta>/<empresa ou interno>/<arquivo>: a pasta da conta isola os anexos de cada cliente
      anexo_path = `${perfil.conta_id}/${pasta}/${crypto.randomUUID()}.${ext}`
      const up = await supabase.storage.from('anexos').upload(anexo_path, pronto.arquivo, { contentType: pronto.tipo })
      if (up.error) {
        setSalvando(false)
        return setErro('Falha ao enviar o anexo: ' + traduzErro(up.error))
      }
    }
    const { error } = await supabase.from('registros').insert({
      tipo_id: item.tipo_id,
      alvo: item.alvo,
      ref_id: item.ref_id,
      emissao,
      vencimento,
      responsavel: responsavel || null,
      observacao: observacao || null,
      anexo_path,
    })
    setSalvando(false)
    if (error) return setErro(traduzErro(error))
    onSalvo?.()
    onFechar()
  }

  return (
    <Dialogo aberto={Boolean(item)} onFechar={onFechar} titulo={item.situacao === 'pend' ? 'Registrar documento' : 'Renovar documento'}>
      <form onSubmit={salvar} className="form">
        <div>
          <b>{item.tipo_nome}</b> <span className="mut">· {item.base_legal}</span>
          <br />
          {item.ref_nome}
        </div>
        <label>
          Data de emissão / realização
          <input type="date" required value={emissao} max={hoje}
            onChange={(e) => { setEmissao(e.target.value); if (e.target.value) setVencimento(somarMeses(e.target.value, item.meses)) }} />
        </label>
        <label>
          Vencimento (padrão: {mesesTxt(item.meses)})
          <input type="date" required value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
        </label>
        <label>Responsável<input type="text" value={responsavel} onChange={(e) => setResponsavel(e.target.value)} /></label>
        <label>Anexo (certificado, ASO, laudo · PDF, JPG ou PNG, até {limiteDoAlvo(item.alvo) / 1048576} MB; fotos são reduzidas automaticamente)
          <input type="file" accept={ACEITA_ANEXO} onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        </label>
        <label>Observação<input type="text" value={observacao} onChange={(e) => setObservacao(e.target.value)} /></label>
        {perfil?.papel === 'terceirizada' && <p className="mut peq">O documento vai para aprovação da contratante e só passa a contar depois de aprovado.</p>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acts">
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Dialogo>
  )
}

// Etiqueta do último envio da contratada: em análise ou reprovado (com o motivo)
export function Analise({ i }) {
  if (i.analise === 'pendente') return <span className="pill analise">Aguardando aprovação</span>
  if (i.analise === 'reprovado') return <span className="analise-rep peq"><span className="pill venc">Envio reprovado</span>{i.analise_motivo && <> {i.analise_motivo}</>}</span>
  return null
}

export async function abrirAnexo(caminho) {
  // Abre a aba antes do await para o celular não bloquear como pop-up
  const aba = window.open('about:blank', '_blank')
  const { data, error } = await supabase.storage.from('anexos').createSignedUrl(caminho, 300)
  if (error) {
    aba?.close()
    return window.alert('Não foi possível abrir o anexo: ' + traduzErro(error))
  }
  if (aba) aba.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

const VAZIO = {
  colaborador: (i) => (i.ativo === false ? 'Colaborador desligado: não há documentos exigidos.' : 'A função deste colaborador não tem exigências na matriz.'),
  equipamento: (i) => (i.ativo === false ? 'Equipamento baixado: não há documentos exigidos.' : 'Nenhum documento marcado para este equipamento.'),
  obra: (i) => (i.ativa === false ? 'Obra encerrada: não há documentos exigidos.' : 'Nenhum documento exigido para esta obra (veja a matriz obra × documentos).'),
  empresa: (i) => (i.ativa === false ? 'Empresa inativa: não há documentos exigidos.' : 'Nenhum documento de empresa ativo.'),
}

// Documentos de um único colaborador, equipamento, obra ou empresa, com registrar / renovar / anexo
export function DocumentosDoItem({ alvo, item, onFechar }) {
  const { obrigacoesTodas, recarregar } = useDados()
  const { perfil } = useAuth()
  const interna = ['admin', 'tecnico', 'operador'].includes(perfil?.papel)
  const [editando, setEditando] = useState(null)
  const [erroNa, setErroNa] = useState('')
  const docs = item
    ? obrigacoesTodas.filter((i) => i.alvo === alvo && i.ref_id === item.id)
      .sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao] || (a.dias ?? 0) - (b.dias ?? 0))
    : []
  async function marcarNa(i, marcar) {
    setErroNa('')
    const { error } = marcar
      ? await supabase.from('nao_aplica').insert({ tipo_id: i.tipo_id, ref_id: i.ref_id })
      : await supabase.from('nao_aplica').delete().eq('tipo_id', i.tipo_id).eq('ref_id', i.ref_id)
    if (error) return setErroNa(traduzErro(error))
    recarregar()
  }

  return (
    <>
      <Dialogo aberto={Boolean(item) && !editando} onFechar={onFechar} titulo={item ? `Documentos · ${item.nome}` : ''}>
        {item && (
          <div className="form">
            {docs.length === 0 && (
              <p className="vazio">{VAZIO[alvo]?.(item) ?? 'Nenhum documento exigido.'}</p>
            )}
            <div className="docs-obra">
              {docs.map((i) => (
                <div key={i.tipo_id} className="doc-item">
                  <span><b>{i.tipo_nome}</b><br /><span className="mut peq">{i.base_legal} · a cada {mesesTxt(i.meses)}</span></span>
                  <span className="doc-item-sit">
                    <Pill s={i.situacao} />
                    {i.vencimento && <span className="mut peq">{i.situacao === 'venc' ? 'venceu em' : 'até'} {dataBR(i.vencimento)} · {quando(i.dias)}</span>}
                    <Analise i={i} />
                  </span>
                  <span className="acoes">
                    {i.situacao === 'na' ? (
                      interna && <button className="sm" onClick={() => marcarNa(i, false)} title="Volta a ser exigido e a contar nos avisos">Voltar a exigir</button>
                    ) : <>
                      {i.anexo_path && <button className="sm" onClick={() => abrirAnexo(i.anexo_path)}>Anexo</button>}
                      <button className="sm" onClick={() => setEditando(i)}>{i.situacao === 'pend' ? 'Registrar' : 'Renovar'}</button>
                      {interna && <button className="sm" onClick={() => marcarNa(i, true)} title="Este documento não se aplica: sai das pendências e dos avisos">N/A</button>}
                    </>}
                  </span>
                </div>
              ))}
            </div>
            {erroNa && <p className="erro" role="alert">{erroNa}</p>}
            <div className="acts"><button className="pri" type="button" onClick={onFechar}>Fechar</button></div>
          </div>
        )}
      </Dialogo>
      <RegistroDialogo item={editando} onFechar={() => setEditando(null)} onSalvo={recarregar} />
    </>
  )
}

// Barra de status dos documentos de uma categoria (empresa, colaborador, obra, equipamento)
const ORDEM_BARRA = ['venc', 'crit', 'aten', 'ok', 'pend']
const TITULO_BARRA = { empresa: 'empresas', colaborador: 'equipe', obra: 'obras', equipamento: 'equipamentos' }
export function BarraStatus({ alvo, itens }) {
  const docs = itens.filter((i) => i.alvo === alvo)
  const total = docs.length
  const conta = Object.fromEntries(ORDEM_BARRA.map((k) => [k, docs.filter((i) => i.situacao === k).length]))
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0)
  const resumo = `Documentos de ${TITULO_BARRA[alvo]}: ${total}. ` + ORDEM_BARRA.map((k) => `${SITUACAO[k]}: ${conta[k]}`).join(', ')
  return (
    <section className="barra-status card" aria-label={`Situação dos documentos de ${TITULO_BARRA[alvo]}`}>
      <div className="barra-topo">
        <b>Documentos de {TITULO_BARRA[alvo]}</b>
        <span className="mut peq">{total === 0 ? 'nenhum exigido' : `${conta.ok} de ${total} vigentes (${pct(conta.ok)}%)`}</span>
      </div>
      {total > 0 && (
        <div className="barra-trilho" role="img" aria-label={resumo}>
          {ORDEM_BARRA.filter((k) => conta[k] > 0).map((k) => (
            <span key={k} className={`barra-seg s-${k}`} style={{ flexGrow: conta[k] }} title={`${SITUACAO[k]}: ${conta[k]} (${pct(conta[k])}%)`} />
          ))}
        </div>
      )}
      <ul className="barra-legenda">
        {ORDEM_BARRA.map((k) => (
          <li key={k} className={conta[k] ? '' : 'zero'}><i className={`s-${k}`} aria-hidden="true" />{SITUACAO[k]} <b>{conta[k]}</b></li>
        ))}
      </ul>
    </section>
  )
}
