import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { useDados } from '../dados'
import { dataBR, traduzErro } from '../lib'
import ExcluirComVinculos from '../ExcluirComVinculos'
import FormEmpresa, { cadastroIncompleto } from '../FormEmpresa'
import { BarraStatus, Dialogo, DocumentosDoItem, Pill } from '../componentes'

// secao: 'obras' | 'empresas' | 'equipamentos' (cada uma é uma aba do submenu Cadastros)
export default function Cadastros({ secao }) {
  const { perfil } = useAuth()
  const { recarregar: recarregarDados, obrigacoes, obrigacoesTodas } = useDados()
  const admin = perfil.papel === 'admin'
  const [obras, setObras] = useState([])
  const [empresas, setEmpresas] = useState([])
  const [vinculos, setVinculos] = useState([])
  const [equips, setEquips] = useState([])
  const [equipTipos, setEquipTipos] = useState([])
  const [tiposEquip, setTiposEquip] = useState([])
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [excluindo, setExcluindo] = useState(null) // { tipo: 'obra' | 'empresa', item }
  const [editandoEquip, setEditandoEquip] = useState(null)
  const [docsObra, setDocsObra] = useState(null)
  const [docsEquip, setDocsEquip] = useState(null)
  const [docsItem, setDocsItem] = useState(null) // { alvo: 'obra' | 'empresa', item }
  const [editandoEmpresa, setEditandoEmpresa] = useState(null) // { nova: true } ou a empresa

  const carregar = useCallback(async () => {
    const r = await Promise.all([
      supabase.from('obras').select('*').order('nome'),
      supabase.from('empresas').select('*').order('nome'),
      supabase.from('empresa_obras').select('*'),
      supabase.from('equipamentos').select('*').order('nome'),
      supabase.from('equipamento_tipos').select('*'),
      supabase.from('tipos_documento').select('id, nome').eq('alvo', 'equipamento').order('nome'),
    ])
    const falha = r.find((x) => x.error)
    if (falha) setErro(traduzErro(falha.error))
    setObras(r[0].data ?? []); setEmpresas(r[1].data ?? []); setVinculos(r[2].data ?? [])
    setEquips(r[3].data ?? []); setEquipTipos(r[4].data ?? []); setTiposEquip(r[5].data ?? [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  // Link direto (sininho / e-mail): ?docs=<id> abre os documentos do item
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    const id = params.get('docs')
    if (!id) return
    const lista = { obras, empresas, equipamentos: equips }[secao] ?? []
    if (lista.length === 0) return
    const item = lista.find((x) => x.id === id)
    if (item) {
      if (secao === 'equipamentos') setDocsEquip(item)
      else setDocsItem({ alvo: secao === 'obras' ? 'obra' : 'empresa', item })
    }
    setParams({}, { replace: true })
  }, [params, secao, obras, empresas, equips, setParams])

  async function executar(promessa) {
    setErro('')
    const { error } = await promessa
    if (error) setErro(traduzErro(error))
    await carregar()
    recarregarDados()
    return !error
  }



  // Equipamento: os documentos registrados para ele são apagados junto.
  async function excluirEquipamento(q) {
    setErro(''); setAviso('')
    const { count, error: e1 } = await supabase.from('registros').select('id', { count: 'exact', head: true })
      .eq('alvo', 'equipamento').eq('ref_id', q.id)
    if (e1) return setErro(traduzErro(e1))
    if (count && !admin) {
      return setErro(`"${q.nome}" tem ${count} ${count === 1 ? 'documento registrado' : 'documentos registrados'}. Só o administrador pode excluí-lo; para tirá-lo das listas, use "Baixar".`)
    }
    const docs = count ? `\n\n${count} ${count === 1 ? 'documento registrado para ele será apagado' : 'documentos registrados para ele serão apagados'} junto.` : ''
    if (!window.confirm(`Excluir o equipamento "${q.nome}"?${docs}\n\nIsso não pode ser desfeito. Para só tirá-lo das listas e manter o histórico, use "Baixar".`)) return
    if (count) {
      const { error } = await supabase.from('registros').delete().eq('alvo', 'equipamento').eq('ref_id', q.id)
      if (error) return setErro(traduzErro(error))
    }
    const { error } = await supabase.from('equipamentos').delete().eq('id', q.id)
    if (error) return setErro(traduzErro(error))
    setAviso(`Equipamento "${q.nome}" excluído.`)
    await carregar()
    recarregarDados()
  }

  const temVinculo = (e, o) => vinculos.some((v) => v.empresa_id === e && v.obra_id === o)
  const alternarVinculo = (e, o) =>
    executar(temVinculo(e, o)
      ? supabase.from('empresa_obras').delete().eq('empresa_id', e).eq('obra_id', o)
      : supabase.from('empresa_obras').insert({ empresa_id: e, obra_id: o }))
  const temTipo = (eq, t) => equipTipos.some((v) => v.equipamento_id === eq && v.tipo_id === t)
  const alternarTipo = (eq, t) =>
    executar(temTipo(eq, t)
      ? supabase.from('equipamento_tipos').delete().eq('equipamento_id', eq).eq('tipo_id', t)
      : supabase.from('equipamento_tipos').insert({ equipamento_id: eq, tipo_id: t }))

  return (
    <>
      <h2>{{ obras: 'Obras', empresas: 'Empresas', equipamentos: 'Equipamentos' }[secao]}</h2>
      <p className="sub">{{
        obras: admin ? 'Obras em andamento e encerradas.' : 'Clique na obra (ou em Documentos) para registrar e renovar os documentos dela.',
        empresas: admin ? 'A sua empresa e as contratadas: documentos de cada uma e as obras em que as contratadas atuam.' : 'Clique na empresa (ou em Documentos) para registrar e renovar os documentos dela.',
        equipamentos: 'Equipamentos das obras e os documentos que cada um exige.',
      }[secao]}</p>
      <BarraStatus alvo={{ obras: 'obra', empresas: 'empresa', equipamentos: 'equipamento' }[secao]} itens={obrigacoes} />
      {erro && <p className="erro" role="alert">{erro}</p>}
      {aviso && <p className="ok-msg" role="status">{aviso}</p>}

      {secao === 'obras' && (
        <section className="secao">
          {admin && <Adicionar rotulo="Nome da obra" onAdicionar={(nome) => executar(supabase.from('obras').insert({ nome }))} />}
          <table className="stack">
            <thead><tr><th>Obra</th><th>Situação</th><th></th></tr></thead>
            <tbody>
              {obras.map((o) => (
                <tr key={o.id} className={o.ativa ? '' : 'desligado'}>
                  <td data-l="Obra"><button type="button" className="link-nome" title="Ver os documentos" onClick={() => setDocsItem({ alvo: 'obra', item: o })}>{o.nome}</button></td>
                  <td data-l="Situação">{o.ativa ? 'Em andamento' : 'Encerrada'}</td>
                  <td data-l="">
                    <div className="acoes">
                      <button className="sm" onClick={() => setDocsItem({ alvo: 'obra', item: o })}>Documentos</button>
                      {admin && <>
                        <button className="sm" onClick={() => executar(supabase.from('obras').update({ ativa: !o.ativa }).eq('id', o.id))}>{o.ativa ? 'Encerrar' : 'Reabrir'}</button>
                        <button className="sm perigo" onClick={() => { setErro(''); setAviso(''); setExcluindo({ tipo: 'obra', item: o }) }}>Excluir</button>
                      </>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {!admin && secao === 'empresas' && (
        <section className="secao">
          <table className="stack">
            <thead><tr><th>Empresa</th><th>CNPJ</th><th>Situação</th><th></th></tr></thead>
            <tbody>
              {[...empresas].sort((a, b) => Number(b.propria) - Number(a.propria)).map((e) => (
                <tr key={e.id} className={e.propria ? 'linha-propria' : e.ativa ? '' : 'desligado'}>
                  <td data-l="Empresa"><button type="button" className="link-nome" title="Ver os documentos" onClick={() => setDocsItem({ alvo: 'empresa', item: e })}>{e.nome}</button>{e.propria && <span className="mut peq"> · própria</span>}{cadastroIncompleto(e) && <> <span className="pill crit peq">Cadastro incompleto</span></>}</td>
                  <td data-l="CNPJ">{e.cnpj || '—'}</td>
                  <td data-l="Situação">{e.propria || e.ativa ? 'Ativa' : 'Inativa'}</td>
                  <td data-l=""><button className="sm" onClick={() => setDocsItem({ alvo: 'empresa', item: e })}>Documentos</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!empresas.some((e) => !e.propria) && <p className="vazio card">Nenhuma empresa terceirizada cadastrada.</p>}
        </section>
      )}

      {admin && secao === 'empresas' && (
        <section className="secao">
          <p className="card mut">A sua empresa ({empresas.find((e) => e.propria)?.nome ?? 'própria'}) já vem dos dados de <Link to="/conta">Minha conta</Link>: clique nela para cuidar dos documentos dela, que são os mesmos da Matriz obra × documentos (PGR, PCMSO, extintores etc.). Cadastre aqui só as empresas terceirizadas, se tiver.</p>
          <div className="tools"><button className="pri" onClick={() => setEditandoEmpresa({ nova: true })}>Nova contratada</button></div>
          <p className="mut peq">Marque as obras em que cada contratada atua: os usuários dela só enxergam essas obras.</p>
          <div className="scroll">
            <table>
              <thead><tr><th>Empresa</th>{obras.filter((o) => o.ativa).map((o) => <th key={o.id} className="c">{o.nome}</th>)}<th></th></tr></thead>
              <tbody>
                {[...empresas].sort((a, b) => Number(b.propria) - Number(a.propria)).map((e) => (
                  <tr key={e.id} className={e.propria ? 'linha-propria' : e.ativa ? '' : 'desligado'}>
                    <td><button type="button" className="link-nome" title="Ver os documentos" onClick={() => setDocsItem({ alvo: 'empresa', item: e })}>{e.nome}</button>{e.propria && <span className="mut peq"> · própria (<Link to="/conta">Minha conta</Link>)</span>}{e.cnpj && <><br /><span className="mut peq">{e.cnpj}</span></>}{cadastroIncompleto(e) && <><br /><span className="pill crit peq">Cadastro incompleto</span></>}</td>
                    {obras.filter((o) => o.ativa).map((o) => (
                      <td key={o.id} className="c">
                        <input type="checkbox" aria-label={`${e.nome} atua em ${o.nome}`} checked={e.propria || temVinculo(e.id, o.id)} disabled={e.propria} onChange={() => alternarVinculo(e.id, o.id)} />
                      </td>
                    ))}
                    <td>
                      {e.propria && <div className="acoes"><button className="sm" onClick={() => setDocsItem({ alvo: 'empresa', item: e })}>Documentos</button></div>}
                      {!e.propria && (
                        <div className="acoes">
                          <button className="sm" onClick={() => setDocsItem({ alvo: 'empresa', item: e })}>Documentos</button>
                          <button className="sm" onClick={() => setEditandoEmpresa(e)}>Editar</button>
                          <button className="sm" onClick={() => executar(supabase.from('empresas').update({ ativa: !e.ativa }).eq('id', e.id))}>{e.ativa ? 'Inativar' : 'Reativar'}</button>
                          <button className="sm perigo" onClick={() => { setErro(''); setAviso(''); setExcluindo({ tipo: 'empresa', item: e }) }}>Excluir</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {secao === 'equipamentos' && <section className="secao">
        <NovoEquipamento obras={obras.filter((o) => o.ativa)} onAdicionar={(nome, obra_id) => executar(supabase.from('equipamentos').insert({ nome, obra_id }))} />
        <div className="scroll">
          <table>
            <thead><tr><th>Equipamento</th><th>Obra</th>{tiposEquip.map((t) => <th key={t.id} className="c">{t.nome}</th>)}<th></th></tr></thead>
            <tbody>
              {equips.map((q) => (
                <tr key={q.id} className={q.ativo ? '' : 'desligado'}>
                  <td><button type="button" className="link-nome" title="Ver os documentos" onClick={() => setDocsEquip(q)}>{q.nome}</button></td>
                  <td>{obras.find((o) => o.id === q.obra_id)?.nome ?? '—'}</td>
                  {tiposEquip.map((t) => (
                    <td key={t.id} className="c"><input type="checkbox" aria-label={`${q.nome}: ${t.nome}`} checked={temTipo(q.id, t.id)} onChange={() => alternarTipo(q.id, t.id)} /></td>
                  ))}
                  <td>
                    <div className="acoes">
                      <button className="sm" onClick={() => setDocsEquip(q)}>Documentos</button>
                      <button className="sm" onClick={() => setEditandoEquip(q)}>Editar</button>
                      <button className="sm" onClick={() => executar(supabase.from('equipamentos').update({ ativo: !q.ativo }).eq('id', q.id))}>{q.ativo ? 'Baixar' : 'Reativar'}</button>
                      <button className="sm perigo" onClick={() => excluirEquipamento(q)}>Excluir</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}
      <DocumentosDoItem alvo="equipamento" item={docsEquip} onFechar={() => setDocsEquip(null)} />
      <DocumentosDoItem alvo={docsItem?.alvo} item={docsItem?.item ?? null} onFechar={() => setDocsItem(null)} />
      <DocumentosObra obra={docsObra} obrigacoes={obrigacoesTodas} onFechar={() => setDocsObra(null)} onMudou={recarregarDados} />
      <EditarEquipamento equipamento={editandoEquip} obras={obras} onFechar={() => setEditandoEquip(null)}
        onSalvar={async (dados) => {
          const ok = await executar(supabase.from('equipamentos').update(dados).eq('id', editandoEquip.id))
          if (ok) { setAviso(`Equipamento "${dados.nome}" atualizado.`); setEditandoEquip(null) }
          return ok
        }} />
      <FormEmpresa aberto={Boolean(editandoEmpresa)} empresa={editandoEmpresa?.nova ? null : editandoEmpresa}
        onFechar={() => setEditandoEmpresa(null)} onSalvo={() => executar(Promise.resolve({ error: null }))} />
      <ExcluirComVinculos alvo={excluindo} obras={obras} empresas={empresas}
        onFechar={() => setExcluindo(null)}
        onExcluido={async (msg) => { setAviso(msg); await carregar(); recarregarDados() }} />
    </>
  )
}

function Adicionar({ rotulo, extra, onAdicionar }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  return (
    <form className="tools" onSubmit={async (e) => { e.preventDefault(); if (await onAdicionar(a.trim(), b.trim())) { setA(''); setB('') } }}>
      <input type="text" required placeholder={rotulo} aria-label={rotulo} value={a} onChange={(e) => setA(e.target.value)} />
      {extra && <input type="text" placeholder={extra} aria-label={extra} value={b} onChange={(e) => setB(e.target.value)} />}
      <button className="pri">Adicionar</button>
    </form>
  )
}

function NovoEquipamento({ obras, onAdicionar }) {
  const [nome, setNome] = useState('')
  const [obra, setObra] = useState('')
  return (
    <form className="tools" onSubmit={async (e) => { e.preventDefault(); if (await onAdicionar(nome.trim(), obra || obras[0]?.id || null)) setNome('') }}>
      <input type="text" required placeholder="Ex.: Grua torre GT-02" aria-label="Nome do equipamento" value={nome} onChange={(e) => setNome(e.target.value)} />
      <select aria-label="Obra" value={obra} onChange={(e) => setObra(e.target.value)}>
        {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
      </select>
      <button className="pri">Adicionar</button>
    </form>
  )
}

function EditarEquipamento({ equipamento, obras, onFechar, onSalvar }) {
  const [nome, setNome] = useState('')
  const [obra, setObra] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    if (equipamento) { setNome(equipamento.nome); setObra(equipamento.obra_id ?? '') }
  }, [equipamento])
  // Obras em andamento, mais a obra atual mesmo se estiver encerrada
  const opcoes = obras.filter((o) => o.ativa || o.id === equipamento?.obra_id)
  return (
    <Dialogo aberto={Boolean(equipamento)} onFechar={onFechar} titulo="Editar equipamento">
      <form className="form" onSubmit={async (e) => {
        e.preventDefault(); setSalvando(true)
        await onSalvar({ nome: nome.trim(), obra_id: obra || null })
        setSalvando(false)
      }}>
        <label>Nome<input type="text" required value={nome} onChange={(e) => setNome(e.target.value)} /></label>
        <label>Obra<select value={obra} onChange={(e) => setObra(e.target.value)}>
          <option value="">Sem obra</option>
          {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}{o.ativa ? '' : ' (encerrada)'}</option>)}
        </select></label>
        <p className="mut peq">Os documentos exigidos são marcados nas colunas da tabela de equipamentos.</p>
        <div className="acts">
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Dialogo>
  )
}

// Documentos exigidos de uma obra (matriz obra × documentos) e a situação de cada um
export function DocumentosObra({ obra, obrigacoes, onFechar, onMudou }) {
  const navegar = useNavigate()
  const [tipos, setTipos] = useState([])
  const [marcados, setMarcados] = useState([])
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    if (!obra) return
    const [t, ot] = await Promise.all([
      supabase.from('tipos_documento').select('id, nome, base_legal, meses').eq('alvo', 'obra').eq('ativo', true).order('nome'),
      supabase.from('obra_tipos').select('tipo_id').eq('obra_id', obra.id),
    ])
    if (t.error || ot.error) setErro(traduzErro(t.error || ot.error))
    setTipos(t.data ?? []); setMarcados((ot.data ?? []).map((x) => x.tipo_id))
  }, [obra])
  useEffect(() => { setErro(''); carregar() }, [carregar])

  async function alternar(tipoId) {
    setErro(''); setOcupado(true)
    const { error } = marcados.includes(tipoId)
      ? await supabase.from('obra_tipos').delete().eq('obra_id', obra.id).eq('tipo_id', tipoId)
      : await supabase.from('obra_tipos').insert({ obra_id: obra.id, tipo_id: tipoId })
    if (error) setErro(traduzErro(error))
    await carregar(); onMudou(); setOcupado(false)
  }

  const situacao = (tipoId) => obrigacoes.find((i) => i.alvo === 'obra' && i.ref_id === obra?.id && i.tipo_id === tipoId)

  return (
    <Dialogo aberto={Boolean(obra)} onFechar={onFechar} titulo={obra ? `Documentos · ${obra.nome}` : ''}>
      {obra && (
        <div className="form">
          <p className="mut peq">Marque os documentos que esta obra precisa ter. A periodicidade de cada um é definida em Matrizes e prazos.</p>
          {tipos.length === 0 && <p className="vazio">Nenhum tipo de documento de obra ativo. Crie em Matrizes e prazos › Documentos de obra.</p>}
          <div className="docs-obra">
            {tipos.map((t) => {
              const exigido = marcados.includes(t.id)
              const s = exigido ? situacao(t.id) : null
              return (
                <label key={t.id} className={`doc-obra ${exigido ? '' : 'desligado'}`}>
                  <input type="checkbox" checked={exigido} disabled={ocupado} onChange={() => alternar(t.id)} />
                  <span><b>{t.nome}</b><br /><span className="mut peq">{t.base_legal} · validade de {t.meses} {t.meses === 1 ? 'mês' : 'meses'}</span></span>
                  <span className="doc-obra-sit">
                    {!exigido ? <span className="mut peq">Não exigido</span>
                      : !obra.ativa ? <span className="mut peq">Obra encerrada</span>
                      : s ? <><Pill s={s.situacao} />{s.vencimento && <span className="mut peq"> {s.situacao === 'venc' ? 'venceu em' : 'até'} {dataBR(s.vencimento)}</span>}</> : <span className="mut peq">Atualizando…</span>}
                  </span>
                </label>
              )
            })}
          </div>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acts">
            <button type="button" onClick={() => navegar(`/documentos?alvo=obra&q=${encodeURIComponent(obra.nome)}`)}>Registrar / ver em Documentos</button>
            <button className="pri" type="button" onClick={onFechar}>Fechar</button>
          </div>
        </div>
      )}
    </Dialogo>
  )
}
