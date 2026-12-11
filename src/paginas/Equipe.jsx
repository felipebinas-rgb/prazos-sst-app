import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { useDados } from '../dados'
import { BarraStatus, Dialogo, DocumentosDoItem, Pill } from '../componentes'
import { temModulo, traduzErro, urlFoto } from '../lib'
import { prepararFotoRosto } from '../anexo'
import Crachas from '../Crachas'
import ImportarColaboradores, { baixarModelo, exportarColaboradores } from '../ImportarColaboradores'
import { IconFileImport, IconFileExport, IconId, IconTableDown } from '@tabler/icons-react'

export default function Equipe() {
  const { perfil } = useAuth()
  const { obrigacoes, obras, obraSel, recarregar, naObra } = useDados()
  const contratada = perfil.papel === 'terceirizada'
  const cracha = temModulo(perfil.contas, 'cracha')
  const [imprimindo, setImprimindo] = useState(false)
  const [colabs, setColabs] = useState([])
  const [funcoes, setFuncoes] = useState([])
  const [empresas, setEmpresas] = useState([])
  const [matriz, setMatriz] = useState([])
  const [tipos, setTipos] = useState([])
  const [mostrarDesligados, setMostrarDesligados] = useState(false)
  const [novo, setNovo] = useState(false)
  const [importando, setImportando] = useState(false)
  const [editando, setEditando] = useState(null)
  const [vendoDocs, setVendoDocs] = useState(null)
  const [excluindo, setExcluindo] = useState(null)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const [c, f, e, m, t] = await Promise.all([
      supabase.from('colaboradores').select('id, nome, cpf, ativo, funcao_id, empresa_id, obra_id, cracha_codigo, foto_path').order('nome'),
      supabase.from('funcoes').select('id, nome').order('nome'),
      supabase.from('empresas').select('id, nome, propria').eq('ativa', true).order('nome'),
      supabase.from('matriz').select('funcao_id, tipo_id'),
      supabase.from('tipos_documento').select('id, nome'),
    ])
    const falha = c.error || f.error || e.error || m.error || t.error
    if (falha) setErro(traduzErro(falha))
    setColabs(c.data ?? []); setFuncoes(f.data ?? []); setEmpresas((e.data ?? []).sort((a, b) => Number(b.propria) - Number(a.propria))); setMatriz(m.data ?? []); setTipos(t.data ?? [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  // Link direto (sininho / e-mail): /cadastros/equipe?docs=<id do colaborador>
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    const id = params.get('docs')
    if (!id || colabs.length === 0) return
    const c = colabs.find((x) => x.id === id)
    if (c) setVendoDocs(c)
    setParams({}, { replace: true })
  }, [params, colabs, setParams])

  const nome = (lista, id) => lista.find((x) => x.id === id)?.nome ?? '—'
  const visiveis = useMemo(
    () => colabs.filter((c) => (mostrarDesligados || c.ativo) && (obraSel === 'todas' || c.obra_id === obraSel)),
    [colabs, mostrarDesligados, obraSel],
  )

  async function alternarAtivo(c) {
    const { error } = await supabase.from('colaboradores').update({ ativo: !c.ativo }).eq('id', c.id)
    if (error) return setErro(traduzErro(error))
    await carregar(); recarregar()
  }

  return (
    <>
      <h2>{contratada ? 'Meus colaboradores' : 'Equipe e terceiros'}</h2>
      <p className="sub">Ao cadastrar alguém numa função, o app gera os ASOs e treinamentos exigidos pela matriz.</p>
      <BarraStatus alvo="colaborador" itens={obrigacoes.filter(naObra)} />
      <div className="tools">
        <button className="pri" onClick={() => setNovo(true)}>Novo colaborador</button>
        <button onClick={() => setImportando(true)}><IconFileImport size={18} stroke={1.75} aria-hidden="true" /> Importar planilha</button>
        <button onClick={baixarModelo} title="Planilha Excel com as colunas certas, exemplos e instruções"><IconTableDown size={18} stroke={1.75} aria-hidden="true" /> Modelo de planilha</button>
        <button onClick={() => exportarColaboradores(visiveis, { funcoes, empresas, obras, obrigacoes }).catch((x) => setErro(x.message))} disabled={!visiveis.length}
          title="Baixa em Excel a lista que está na tela (obra escolhida e, se marcado, os desligados)"><IconFileExport size={18} stroke={1.75} aria-hidden="true" /> Exportar lista</button>
        {cracha && <button onClick={() => setImprimindo(true)} disabled={!visiveis.some((c) => c.ativo)}
          title="Gera um PDF com os crachás (QR code) dos colaboradores ativos que estão na tela"><IconId size={18} stroke={1.75} aria-hidden="true" /> Imprimir crachás</button>}
        <label className="check"><input type="checkbox" checked={mostrarDesligados} onChange={(e) => setMostrarDesligados(e.target.checked)} /> Mostrar desligados</label>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}

      {visiveis.length === 0 ? (
        <p className="vazio card">Nenhum colaborador cadastrado{obraSel !== 'todas' ? ' nesta obra' : ''}.</p>
      ) : (
        <table className="stack">
          <thead><tr><th>Nome</th><th>Função</th><th>Empresa</th><th>Obra</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {visiveis.map((c) => {
              const x = obrigacoes.filter((i) => i.alvo === 'colaborador' && i.ref_id === c.id)
              const n = (k) => x.filter((i) => i.situacao === k).length
              const chips = [['venc', 'vencido(s)'], ['crit', '≤30 dias'], ['pend', 'sem registro']].filter(([k]) => n(k))
              return (
                <tr key={c.id} className={c.ativo ? '' : 'desligado'}>
                  <td data-l="Nome"><button type="button" className="link-nome" title="Ver os documentos" onClick={() => setVendoDocs(c)}>{c.nome}</button></td>
                  <td data-l="Função">{nome(funcoes, c.funcao_id)}</td>
                  <td data-l="Empresa">{nome(empresas, c.empresa_id)}</td>
                  <td data-l="Obra">{nome(obras, c.obra_id)}</td>
                  <td data-l="Situação" className="chips">
                    {!c.ativo ? <span className="mut">Desligado</span>
                      : chips.length ? chips.map(([k, t]) => <Pill key={k} s={k}>{n(k)} {t}</Pill>) : <Pill s="ok" />}
                  </td>
                  <td data-l="">
                    <div className="acoes">
                      <button className="sm" onClick={() => setVendoDocs(c)}>Documentos</button>
                      <button className="sm" onClick={() => setEditando(c)}>Editar</button>
                      <button className="sm" onClick={() => alternarAtivo(c)}>{c.ativo ? 'Desligar' : 'Reativar'}</button>
                      {!c.ativo && perfil.papel === 'admin' && <button className="sm perigo" onClick={() => setExcluindo(c)}>Excluir</button>}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <ImportarColaboradores
        podeCriarFuncao={['admin', 'tecnico'].includes(perfil.papel)}
        aberto={importando}
        onFechar={() => setImportando(false)}
        onImportado={async () => { await carregar(); recarregar() }}
        contratada={contratada}
        empresaDaContratada={perfil.empresa_id}
        colabs={colabs} funcoes={funcoes} empresas={empresas} obras={obras}
      />
      <DocumentosDoItem alvo="colaborador" item={vendoDocs} onFechar={() => setVendoDocs(null)} />
      <ExcluirColaborador colaborador={excluindo} onFechar={() => setExcluindo(null)} onExcluido={async () => { await carregar(); recarregar() }} />
      <Crachas aberto={imprimindo} onFechar={() => setImprimindo(false)} colaboradores={visiveis.filter((c) => c.ativo)}
        nomeDe={{ funcao: (id) => nome(funcoes, id), empresa: (id) => nome(empresas, id) }} conta={perfil.contas} />
      <FormColaborador cracha={cracha} contaId={perfil.conta_id}
        aberto={novo || Boolean(editando)}
        colaborador={editando}
        onFechar={() => { setNovo(false); setEditando(null) }}
        onSalvo={async () => { await carregar(); recarregar() }}
        funcoes={funcoes}
        empresas={contratada ? empresas.filter((e) => e.id === perfil.empresa_id) : empresas}
        obras={obras}
        obraSel={obraSel}
        matriz={matriz}
        tipos={tipos}
      />
    </>
  )
}

// Cadastro (colaborador = null) ou edição de um colaborador existente.
function FormColaborador({ aberto, colaborador, onFechar, onSalvo, funcoes, empresas, obras, obraSel, matriz, tipos, cracha, contaId }) {
  const editar = Boolean(colaborador)
  const [form, setForm] = useState({ nome: '', cpf: '', funcao_id: '', empresa_id: '', obra_id: '' })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setErro('')
    if (colaborador) {
      setForm({
        nome: colaborador.nome ?? '', cpf: colaborador.cpf ?? '', funcao_id: colaborador.funcao_id ?? '',
        empresa_id: colaborador.empresa_id ?? '', obra_id: colaborador.obra_id ?? '',
      })
    } else {
      setForm({ nome: '', cpf: '', funcao_id: funcoes[0]?.id ?? '', empresa_id: empresas[0]?.id ?? '', obra_id: obraSel !== 'todas' ? obraSel : obras[0]?.id ?? '' })
    }
  }, [aberto, colaborador]) // eslint-disable-line react-hooks/exhaustive-deps

  const campo = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) })
  const exigidos = (funcaoId) => matriz.filter((m) => m.funcao_id === funcaoId).map((m) => m.tipo_id)
  const nomeTipo = (id) => tipos.find((t) => t.id === id)?.nome
  const novos = exigidos(form.funcao_id)

  let resumo
  if (editar && form.funcao_id !== colaborador.funcao_id) {
    const antigos = exigidos(colaborador.funcao_id)
    const entram = novos.filter((t) => !antigos.includes(t)).map(nomeTipo).filter(Boolean)
    const saem = antigos.filter((t) => !novos.includes(t)).map(nomeTipo).filter(Boolean)
    const partes = []
    if (entram.length) partes.push(`Passa a exigir: ${entram.join(', ')}.`)
    if (saem.length) partes.push(`Deixa de exigir: ${saem.join(', ')} (os registros já feitos continuam no histórico).`)
    resumo = partes.length ? partes.join(' ') : 'A nova função exige os mesmos documentos.'
  } else if (!editar) {
    const g = novos.map(nomeTipo).filter(Boolean)
    resumo = g.length ? `Vai gerar: ${g.join(', ')}.` : 'Esta função não tem exigências na matriz.'
  }

  // A obra atual aparece mesmo se estiver encerrada, para não sumir do select.
  const opcoesObra = editar && colaborador.obra_id && !obras.some((o) => o.id === colaborador.obra_id)
    ? [...obras, { id: colaborador.obra_id, nome: '(obra encerrada)' }]
    : obras

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    setSalvando(true)
    const dados = {
      nome: form.nome.trim(), cpf: form.cpf.trim() || null, funcao_id: form.funcao_id, empresa_id: form.empresa_id || null, obra_id: form.obra_id || null,
    }
    const { error } = editar
      ? await supabase.from('colaboradores').update(dados).eq('id', colaborador.id)
      : await supabase.from('colaboradores').insert(dados)
    setSalvando(false)
    if (error) return setErro(traduzErro(error))
    onSalvo(); onFechar()
  }

  return (
    <Dialogo aberto={aberto} onFechar={onFechar} titulo={editar ? 'Editar colaborador' : 'Novo colaborador'}>
      <form onSubmit={salvar} className="form">
        <label>Nome completo<input type="text" required {...campo('nome')} /></label>
        <label>CPF (opcional)<input type="text" inputMode="numeric" {...campo('cpf')} /></label>
        <label>Função<select required {...campo('funcao_id')}>{funcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
        <label>Empresa<select required={!editar} {...campo('empresa_id')}>
          {editar && <option value="">Sem empresa</option>}
          {empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}{x.propria ? ' (própria)' : ''}</option>)}
        </select></label>
        <label>Obra<select {...campo('obra_id')}>
          {editar && <option value="">Sem obra</option>}
          {opcoesObra.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </select></label>
        {resumo && <p className="mut">{resumo}</p>}
        {editar && cracha && <FotoColaborador colaborador={colaborador} contaId={contaId} onMudou={onSalvo} />}
        {editar && cracha && (
          <p className="cracha-novo mut peq">Crachá perdido? <button type="button" className="sm" onClick={async () => {
            if (!window.confirm(`Gerar um novo código para o crachá de ${colaborador.nome}? O crachá impresso atual deixa de funcionar e é preciso imprimir outro.`)) return
            const { error } = await supabase.from('colaboradores').update({ cracha_codigo: crypto.randomUUID().replaceAll('-', '') }).eq('id', colaborador.id)
            if (error) return setErro(traduzErro(error))
            onSalvo(); onFechar()
          }}>Gerar novo código do crachá</button></p>
        )}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acts">
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : editar ? 'Salvar' : 'Cadastrar'}</button>
        </div>
      </form>
    </Dialogo>
  )
}

// Foto de rosto do colaborador (crachá). No celular, o botão abre a câmera frontal.
function FotoColaborador({ colaborador, contaId, onMudou }) {
  const [foto, setFoto] = useState(colaborador.foto_path)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  useEffect(() => { setFoto(colaborador.foto_path); setErro('') }, [colaborador])

  async function enviar(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErro(''); setEnviando(true)
    try {
      const blob = await prepararFotoRosto(f)
      const caminho = `${contaId}/${colaborador.id}-${crypto.randomUUID().slice(0, 8)}.jpg`
      const up = await supabase.storage.from('fotos').upload(caminho, blob, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const { error } = await supabase.from('colaboradores').update({ foto_path: caminho }).eq('id', colaborador.id)
      if (error) { await supabase.storage.from('fotos').remove([caminho]); throw error }
      if (foto) await supabase.storage.from('fotos').remove([foto])
      setFoto(caminho); onMudou?.()
    } catch (x) { setErro(x.message?.includes('row-level') ? 'Sem permissão para alterar a foto deste colaborador.' : traduzErro(x)) }
    setEnviando(false)
  }

  async function remover() {
    if (!window.confirm(`Remover a foto de ${colaborador.nome}?`)) return
    const { error } = await supabase.from('colaboradores').update({ foto_path: null }).eq('id', colaborador.id)
    if (error) return setErro(traduzErro(error))
    await supabase.storage.from('fotos').remove([foto])
    setFoto(null); onMudou?.()
  }

  return (
    <div className="foto-colab">
      {foto ? <img src={urlFoto(foto)} alt={`Foto de ${colaborador.nome}`} /> : <div className="foto-vazia" aria-hidden="true">sem foto</div>}
      <div>
        <p className="peq"><b>Foto do crachá</b><br /><span className="mut">Aparece no crachá e na tela do QR code, para a portaria conferir o rosto.</span></p>
        <label className={`btn-arquivo sm${enviando ? ' desab' : ''}`}>
          <input type="file" accept="image/*" capture="user" onChange={enviar} disabled={enviando} />
          {enviando ? 'Enviando…' : foto ? 'Trocar foto' : 'Adicionar foto'}
        </label>
        {foto && !enviando && <button type="button" className="sm" onClick={remover}>Remover</button>}
        {erro && <p className="erro" role="alert">{erro}</p>}
      </div>
    </div>
  )
}

// Exclusão definitiva (só admin, só desligado): 1) digita o nome; 2) "Tem certeza?"
function ExcluirColaborador({ colaborador, onFechar, onExcluido }) {
  const { obrigacoesTodas } = useDados()
  const [etapa, setEtapa] = useState(1)
  const [nomeDigitado, setNomeDigitado] = useState('')
  const [erro, setErro] = useState('')
  const [excluindo, setExcluindo] = useState(false)
  useEffect(() => { setEtapa(1); setNomeDigitado(''); setErro('') }, [colaborador])
  if (!colaborador) return null
  const docs = obrigacoesTodas.filter((i) => i.alvo === 'colaborador' && i.ref_id === colaborador.id && i.registro_id)
  const confere = nomeDigitado.trim().toLocaleLowerCase('pt-BR') === colaborador.nome.trim().toLocaleLowerCase('pt-BR')
  async function excluir() {
    setErro(''); setExcluindo(true)
    const { data, error } = await supabase.rpc('excluir_colaborador', { p_id: colaborador.id })
    if (error) { setExcluindo(false); return setErro(traduzErro(error)) }
    // Arquivos: o banco já não aponta para eles; se algum não sair agora, não aparece em lugar nenhum
    if (data?.anexos?.length) await supabase.storage.from('anexos').remove(data.anexos)
    if (data?.foto) await supabase.storage.from('fotos').remove([data.foto])
    setExcluindo(false)
    await onExcluido()
    onFechar()
  }
  return (
    <Dialogo aberto onFechar={onFechar} titulo={etapa === 1 ? `Excluir ${colaborador.nome}` : 'Tem certeza da exclusão?'}>
      {etapa === 1 ? (
        <form className="form" onSubmit={(e) => { e.preventDefault(); if (confere) setEtapa(2) }}>
          <p>Isto apaga <b>definitivamente</b> o colaborador e tudo o que é dele: {docs.length ? <b>{docs.length} {docs.length === 1 ? 'documento registrado' : 'documentos registrados'}</b> : 'documentos registrados'} com os anexos, a foto do crachá e o histórico.</p>
          <p className="aviso">Os documentos servem de prova em fiscalização ou acidente. Se ele só saiu da empresa, deixe <b>desligado</b>.</p>
          <label>Para confirmar, digite o nome do colaborador
            <input value={nomeDigitado} onChange={(e) => setNomeDigitado(e.target.value)} placeholder={colaborador.nome} autoComplete="off" autoFocus />
          </label>
          <div className="acts">
            <button type="button" onClick={onFechar}>Cancelar</button>
            <button type="submit" className="perigo" disabled={!confere}>Continuar</button>
          </div>
        </form>
      ) : (
        <div className="form">
          <p><b>{colaborador.nome}</b> e {docs.length ? `${docs.length} ${docs.length === 1 ? 'documento' : 'documentos'}` : 'os documentos dele'} serão apagados. <b>Esta ação não pode ser desfeita.</b></p>
          <p className="mut peq">A exclusão fica registrada no histórico de alterações (quem excluiu e quando).</p>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acts">
            <button type="button" onClick={onFechar} disabled={excluindo}>Não, cancelar</button>
            <button type="button" className="perigo-pri" onClick={excluir} disabled={excluindo}>{excluindo ? 'Excluindo…' : 'Sim, excluir definitivamente'}</button>
          </div>
        </div>
      )}
    </Dialogo>
  )
}
