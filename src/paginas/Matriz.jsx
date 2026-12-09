import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { ALVO, traduzErro } from '../lib'
import { IconPencil, IconTrash } from '@tabler/icons-react'
import { Dialogo } from '../componentes'

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)

// Grupos da tabela de periodicidade, na ordem das matrizes da tela
const GRUPOS = [
  ['colaborador', 'Matriz de função (colaboradores)'],
  ['obra', 'Matriz de obra (também vale para a sua empresa)'],
  ['equipamento', 'Equipamentos'],
  ['empresa', 'Empresas contratadas'],
]

// secao: 'funcao' | 'obra' | 'prazos' (abas do submenu Matrizes e prazos)
export default function Matriz({ secao = 'funcao' }) {
  const { recarregar, obras } = useDados()
  const [funcoes, setFuncoes] = useState([])
  const [tipos, setTipos] = useState([])
  // Matriz de função em tabela ou em cartões (escolha guardada no navegador)
  const [modo, setModo] = useState(() => { try { return localStorage.getItem('matriz-modo') || 'tabela' } catch { return 'tabela' } })
  const mudarModo = (m) => { setModo(m); try { localStorage.setItem('matriz-modo', m) } catch { /* sem storage */ } }
  const [colabsPorFuncao, setColabsPorFuncao] = useState({})
  useEffect(() => {
    if (secao !== 'funcao') return
    supabase.from('colaboradores').select('funcao_id').eq('ativo', true).then(({ data }) => {
      const c = {}; (data ?? []).forEach((x) => { c[x.funcao_id] = (c[x.funcao_id] ?? 0) + 1 }); setColabsPorFuncao(c)
    })
  }, [secao])
  const [matriz, setMatriz] = useState([])
  const [obraTipos, setObraTipos] = useState([])
  const [erro, setErro] = useState('')
  const [novaFuncao, setNovaFuncao] = useState('')
  const [novoTipo, setNovoTipo] = useState({ nome: '', base_legal: '', alvo: 'colaborador', meses: 12 })
  const [editandoDoc, setEditandoDoc] = useState(null)

  const carregar = useCallback(async () => {
    const [f, t, m, ot] = await Promise.all([
      supabase.from('funcoes').select('*').order('nome'),
      supabase.from('tipos_documento').select('*').order('alvo').order('nome'),
      supabase.from('matriz').select('*'),
      supabase.from('obra_tipos').select('*'),
    ])
    const falha = f.error || t.error || m.error || ot.error
    if (falha) setErro(traduzErro(falha))
    setFuncoes(f.data ?? []); setTipos(t.data ?? []); setMatriz(m.data ?? []); setObraTipos(ot.data ?? [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function executar(promessa) {
    setErro('')
    const { error } = await promessa
    if (error) setErro(traduzErro(error))
    await carregar()
    recarregar()
    return !error
  }


  // Exclui só se nada depender do item; senão explica o que fazer
  async function excluir(pergunta, consulta, dica) {
    if (!window.confirm(`${pergunta}\n\nIsso não pode ser desfeito.`)) return
    setErro('')
    const { error } = await consulta()
    if (error) setErro(error.code === '23503' ? `Não foi possível excluir: ${dica}` : traduzErro(error))
    await carregar()
    recarregar()
  }

  const porNome = (x, y) => x.nome.localeCompare(y.nome)
  const porOrdem = (x, y) => (x.ordem ?? 1000) - (y.ordem ?? 1000) || porNome(x, y)
  const tiposColab = tipos.filter((t) => t.alvo === 'colaborador' && t.ativo).sort(porOrdem)

  // Move uma exigência uma posição para a esquerda (-1) ou direita (+1) e renumera a lista
  async function moverColuna(t, passo) {
    const lista = tipos.filter((x) => x.alvo === 'colaborador').sort((a, b) => (b.ativo - a.ativo) || porOrdem(a, b))
    const i = lista.findIndex((x) => x.id === t.id), j = i + passo
    if (i < 0 || j < 0 || j >= lista.length) return
    ;[lista[i], lista[j]] = [lista[j], lista[i]]
    const mudancas = lista.map((x, n) => ({ x, n: n + 1 })).filter(({ x, n }) => x.ordem !== n)
    setErro('')
    setTipos((atual) => atual.map((x) => { const m = mudancas.find((c) => c.x.id === x.id); return m ? { ...x, ordem: m.n } : x }))
    const res = await Promise.all(mudancas.map(({ x, n }) => supabase.from('tipos_documento').update({ ordem: n }).eq('id', x.id)))
    const falha = res.find((r) => r.error)
    if (falha) { setErro(traduzErro(falha.error)); carregar() }
  }
  const marcado = (f, t) => matriz.some((m) => m.funcao_id === f && m.tipo_id === t)
  const alternar = (f, t) =>
    executar(marcado(f, t)
      ? supabase.from('matriz').delete().eq('funcao_id', f).eq('tipo_id', t)
      : supabase.from('matriz').insert({ funcao_id: f, tipo_id: t }))

  const tiposObra = tipos.filter((t) => t.alvo === 'obra' && t.ativo).sort(porNome)
  const obraMarcada = (o, t) => obraTipos.some((x) => x.obra_id === o && x.tipo_id === t)
  const alternarObra = (o, t) =>
    executar(obraMarcada(o, t)
      ? supabase.from('obra_tipos').delete().eq('obra_id', o).eq('tipo_id', t)
      : supabase.from('obra_tipos').insert({ obra_id: o, tipo_id: t }))
  const obrasOrdenadas = [...obras].sort((a, b) => (b.ativa - a.ativa) || a.nome.localeCompare(b.nome))

  // Exigência / documento: criar, editar e excluir (mesmo padrão nas duas matrizes)
  async function adicionarDoc(alvo, dados) {
    const id = slug(dados.nome)
    if (!id) return false
    if (tipos.some((t) => t.id === id)) { setErro(`Já existe um documento com esse nome ("${dados.nome.trim()}").`); return false }
    return executar(supabase.from('tipos_documento').insert({
      id, alvo, nome: dados.nome.trim(), base_legal: dados.base_legal.trim() || null, meses: Number(dados.meses),
    }))
  }
  const excluirDoc = (t, ondeSai) => excluir(`Excluir "${t.nome}"?\n\nEle sai de ${ondeSai}.`, () => supabase.from('tipos_documento').delete().eq('id', t.id),
    `já existem registros de "${t.nome}". Use "Desativar" na tabela de periodicidade para tirá-lo das exigências e manter o histórico.`)
  // Cabeçalho compacto de cada coluna: setas (só na matriz de função), editar e excluir em ícones
  const cabecalho = (t, ondeSai, mover) => (
    <th key={t.id} className="c cab-doc">
      {mover && (
        <div className="cab-doc-acoes">
          <button className="sm icone" aria-label={`Mover ${t.nome} para a esquerda`} title="Mover para a esquerda" disabled={mover.primeiro} onClick={() => moverColuna(t, -1)}>←</button>
          <button className="sm icone" aria-label={`Mover ${t.nome} para a direita`} title="Mover para a direita" disabled={mover.ultimo} onClick={() => moverColuna(t, 1)}>→</button>
        </div>
      )}
      <div className="cab-doc-acoes">
        <button className="sm icone" aria-label={`Editar ${t.nome}`} title="Editar" onClick={() => setEditandoDoc(t)}><IconPencil size={15} stroke={1.75} aria-hidden="true" /></button>
        <button className="sm perigo icone" aria-label={`Excluir ${t.nome}`} title="Excluir" onClick={() => excluirDoc(t, ondeSai)}><IconTrash size={15} stroke={1.75} aria-hidden="true" /></button>
      </div>
      <span className="cab-doc-nome" title={t.nome}>{t.nome}</span>
      <span className="mut peq cab-doc-info">{t.base_legal || '—'} · {t.meses}m</span>
    </th>
  )

  async function salvarAviso(t, campo, valor) {
    const v = valor === '' ? null : parseInt(valor, 10)
    if (v !== null && (!v || v < 1 || v > 365)) return setErro('Aviso: use de 1 a 365 dias antes do vencimento (ou deixe vazio).')
    if (v === (t[campo] ?? null)) return
    await executar(supabase.from('tipos_documento').update({ [campo]: v }).eq('id', t.id))
  }

  async function salvarMeses(t, valor) {
    const m = parseInt(valor, 10)
    if (!m || m < 1 || m > 120 || m === t.meses) return
    await executar(supabase.from('tipos_documento').update({ meses: m }).eq('id', t.id))
  }

  return (
    <>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {secao === 'funcao' && <>
      <h2>Matriz função × exigências</h2>
      <p className="sub">Marque o que cada função precisa. As obrigações dos colaboradores são recalculadas na hora.</p>
      <form className="tools" onSubmit={async (e) => { e.preventDefault(); if (await executar(supabase.from('funcoes').insert({ nome: novaFuncao.trim() }))) setNovaFuncao('') }}>
        <input type="text" required placeholder="Nova função (ex.: Pintor)" aria-label="Nova função" value={novaFuncao} onChange={(e) => setNovaFuncao(e.target.value)} />
        <button className="pri">Adicionar função</button>
      </form>
      <NovoDocumento rotulo="Adicionar exigência" exemplo="Nova exigência (ex.: NR-18 Andaimes)" onAdicionar={(d) => adicionarDoc('colaborador', d)} />
      <div className="alternar-modo" role="group" aria-label="Forma de ver a matriz">
        <span className="mut peq">Ver como:</span>
        <button className={`sm${modo === 'tabela' ? ' ativo' : ''}`} aria-pressed={modo === 'tabela'} onClick={() => mudarModo('tabela')}>Tabela</button>
        <button className={`sm${modo === 'cartoes' ? ' ativo' : ''}`} aria-pressed={modo === 'cartoes'} onClick={() => mudarModo('cartoes')}>Cartões</button>
      </div>
      {modo === 'cartoes' ? (
        <div className="matriz-cartoes">
          <div className="cartoes-funcao">
            {funcoes.map((f) => {
              const n = tiposColab.filter((t) => marcado(f.id, t.id)).length
              const pessoas = colabsPorFuncao[f.id] ?? 0
              return (
                <section key={f.id} className="card cartao-funcao">
                  <div className="cartao-funcao-topo">
                    <div><b>{f.nome}</b><br /><span className="mut peq">{n} de {tiposColab.length} exigências · {pessoas} {pessoas === 1 ? 'colaborador' : 'colaboradores'}</span></div>
                    <button className="sm perigo" aria-label={`Excluir a função ${f.nome}`} onClick={() => excluir(`Excluir a função "${f.nome}"?`, () => supabase.from('funcoes').delete().eq('id', f.id),
                      'ainda há colaboradores cadastrados nesta função, inclusive desligados.')}>Excluir</button>
                  </div>
                  <div className="etiquetas">
                    {tiposColab.map((t) => {
                      const on = marcado(f.id, t.id)
                      return (
                        <button key={t.id} type="button" className={`etiqueta${on ? ' on' : ''}`} aria-pressed={on} title={t.base_legal || ''} onClick={() => alternar(f.id, t.id)}>
                          {on && <span aria-hidden="true">✓ </span>}{t.nome}
                        </button>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
          <section className="card">
            <h3>Exigências <span className="mut peq normal">· a ordem vale para os cartões e para a aba Prazos e avisos</span></h3>
            <ul className="lista-exig">
              {tiposColab.map((t, n) => (
                <li key={t.id}>
                  <button className="sm" aria-label={`Subir ${t.nome}`} title="Subir" disabled={n === 0} onClick={() => moverColuna(t, -1)}>↑</button>
                  <button className="sm" aria-label={`Descer ${t.nome}`} title="Descer" disabled={n === tiposColab.length - 1} onClick={() => moverColuna(t, 1)}>↓</button>
                  <span className="lista-exig-nome"><b>{t.nome}</b> <span className="mut peq">{t.base_legal || '—'} · {t.meses} {t.meses === 1 ? 'mês' : 'meses'} · {funcoes.filter((f) => marcado(f.id, t.id)).length} de {funcoes.length} funções</span></span>
                  <button className="sm icone" aria-label={`Editar ${t.nome}`} title="Editar" onClick={() => setEditandoDoc(t)}><IconPencil size={17} stroke={1.75} aria-hidden="true" /></button>
                  <button className="sm perigo icone" aria-label={`Excluir ${t.nome}`} title="Excluir" onClick={() => excluirDoc(t, 'todas as funções')}><IconTrash size={17} stroke={1.75} aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
      <div className="scroll">
        <table className="matriz-tab">
          <thead>
            <tr><th>Função</th>{tiposColab.map((t, n) => cabecalho(t, 'todas as funções', { primeiro: n === 0, ultimo: n === tiposColab.length - 1 }))}</tr>
          </thead>
          <tbody>
            {funcoes.map((f) => (
              <tr key={f.id}>
                <td>
                  <div className="nome-acao">
                    <b>{f.nome}</b>
                    <button className="sm perigo" aria-label={`Excluir a função ${f.nome}`} onClick={() => excluir(`Excluir a função "${f.nome}"?`, () => supabase.from('funcoes').delete().eq('id', f.id),
                      'ainda há colaboradores cadastrados nesta função, inclusive desligados.')}>Excluir</button>
                  </div>
                </td>
                {tiposColab.map((t) => (
                  <td key={t.id} className="c">
                    <input type="checkbox" aria-label={`${f.nome}: ${t.nome}`} checked={marcado(f.id, t.id)} onChange={() => alternar(f.id, t.id)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      </>}

      {secao === 'obra' && <>
      <h2>Matriz obra × documentos</h2>
      <p className="sub">Documentos que cada obra precisa ter (PCMSO, PGR e outros). Uma obra nova já entra com todos marcados; desmarque o que não se aplica. Um documento novo entra marcado em todas as obras. A <b>sua empresa</b> segue sempre esta mesma lista completa, tenha obra ou não (Cadastros › Empresas › Documentos).</p>
      <NovoDocumento rotulo="Adicionar documento" exemplo="Novo documento (ex.: Alvará de execução)" onAdicionar={(d) => adicionarDoc('obra', d)} />
            {tiposObra.length === 0 ? <p className="vazio card">Nenhum tipo de documento de obra ativo.</p> : obras.length === 0 ? <p className="vazio card">Nenhuma obra cadastrada. Os documentos de obra continuam valendo para a sua empresa.</p> : (
        <div className="scroll">
          <table className="matriz-tab">
            <thead>
              <tr><th>Obra</th>{tiposObra.map((t) => cabecalho(t, 'todas as obras'))}</tr>
            </thead>
            <tbody>
              {obrasOrdenadas.map((o) => (
                <tr key={o.id} className={o.ativa ? '' : 'desligado'}>
                  <td><b>{o.nome}</b>{!o.ativa && <span className="mut peq"> · encerrada</span>}</td>
                  {tiposObra.map((t) => (
                    <td key={t.id} className="c">
                      <input type="checkbox" aria-label={`${o.nome}: ${t.nome}`} checked={obraMarcada(o.id, t.id)} onChange={() => alternarObra(o.id, t.id)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      </>}

      {secao === 'prazos' && <>
      <h2>Prazos e avisos de cada documento</h2>
      <p className="sub">Avisos: quantos dias antes do vencimento todos os usuários recebem e-mail e veem o alerta no sininho (até 3 por documento; deixe vazio para não usar). Padrões editáveis. Onde a NR não fixa prazo (NR-11, NR-12 e outras), vale o que a empresa definir no PGR. Valide com o SESMT e o médico coordenador.</p>
      {GRUPOS.map(([alvo, titulo]) => {
        // Mesma ordem das colunas da matriz; os desativados vão para o fim
        const lista = tipos.filter((t) => t.alvo === alvo).sort((x, y) => (y.ativo - x.ativo) || (alvo === 'colaborador' ? porOrdem(x, y) : x.nome.localeCompare(y.nome)))
        if (!lista.length) return null
        return (
          <section key={alvo} className="grupo-periodicidade">
            <h3>{titulo}</h3>
            <table className="stack">
              <thead><tr><th>Documento</th><th>Base</th><th>Validade (meses)</th><th>Avisos (dias antes)</th><th></th></tr></thead>
              <tbody>
                {lista.map((t) => (
                  <tr key={t.id} className={t.ativo ? '' : 'desligado'}>
                    <td data-l="Documento"><b>{t.nome}</b>{!t.ativo && <span className="mut peq"> · desativado</span>}</td>
                    <td data-l="Base">{t.base_legal || '—'}</td>
                    <td data-l="Validade (meses)">
                      <input type="number" min="1" max="120" className="curto" defaultValue={t.meses} key={t.meses}
                        aria-label={`Validade em meses de ${t.nome}`} onBlur={(e) => salvarMeses(t, e.target.value)} />
                    </td>
                    <td data-l="Avisos (dias antes)">
                      <div className="avisos-campos">
                        {['aviso1', 'aviso2', 'aviso3'].map((k, n) => (
                          <input key={k + (t[k] ?? '')} type="number" min="1" max="365" className="mini" placeholder="—" defaultValue={t[k] ?? ''}
                            aria-label={`${n + 1}º aviso de ${t.nome}, em dias antes do vencimento`} title={`${n + 1}º aviso`}
                            onBlur={(e) => salvarAviso(t, k, e.target.value)} />
                        ))}
                      </div>
                    </td>
                    <td data-l="">
                      <div className="acoes">
                        <button className="sm" onClick={() => executar(supabase.from('tipos_documento').update({ ativo: !t.ativo }).eq('id', t.id))}>{t.ativo ? 'Desativar' : 'Ativar'}</button>
                        <button className="sm perigo" onClick={() => excluir(`Excluir o tipo de documento "${t.nome}"?`, () => supabase.from('tipos_documento').delete().eq('id', t.id),
                          'já existem documentos registrados deste tipo. Use "Desativar" para tirá-lo das exigências e manter o histórico.')}>Excluir</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      })}

      <h3 className="espaco">Novo tipo de documento</h3>
      <form className="tools" onSubmit={async (e) => {
        e.preventDefault()
        const id = slug(novoTipo.nome)
        if (!id) return
        if (await executar(supabase.from('tipos_documento').insert({ ...novoTipo, id, meses: Number(novoTipo.meses) })))
          setNovoTipo({ nome: '', base_legal: '', alvo: 'colaborador', meses: 12 })
      }}>
        <input type="text" required placeholder="Nome (ex.: NR-18 Andaimes)" aria-label="Nome do documento" value={novoTipo.nome} onChange={(e) => setNovoTipo({ ...novoTipo, nome: e.target.value })} />
        <input type="text" placeholder="Base legal (ex.: NR-18)" aria-label="Base legal" value={novoTipo.base_legal} onChange={(e) => setNovoTipo({ ...novoTipo, base_legal: e.target.value })} />
        <select aria-label="Aplica-se a" value={novoTipo.alvo} onChange={(e) => setNovoTipo({ ...novoTipo, alvo: e.target.value })}>
          {Object.entries(ALVO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input type="number" min="1" max="120" className="curto" aria-label="Validade em meses" value={novoTipo.meses} onChange={(e) => setNovoTipo({ ...novoTipo, meses: e.target.value })} />
        <button className="pri">Adicionar</button>
      </form>
      </>}
      <EditarDocumento tipo={editandoDoc} onFechar={() => setEditandoDoc(null)}
        onSalvar={async (d) => {
          const ok = await executar(supabase.from('tipos_documento').update({
            nome: d.nome.trim(), base_legal: d.base_legal.trim() || null, meses: Number(d.meses),
            aviso1: d.aviso1 === '' ? null : Number(d.aviso1), aviso2: d.aviso2 === '' ? null : Number(d.aviso2), aviso3: d.aviso3 === '' ? null : Number(d.aviso3),
          }).eq('id', editandoDoc.id))
          if (ok) setEditandoDoc(null)
        }} />
    </>
  )
}

// Formulário de nova exigência / novo documento (nome, base legal, validade)
function NovoDocumento({ rotulo, exemplo, onAdicionar }) {
  const vazio = { nome: '', base_legal: '', meses: 12 }
  const [d, setD] = useState(vazio)
  return (
    <form className="tools" onSubmit={async (e) => { e.preventDefault(); if (await onAdicionar(d)) setD(vazio) }}>
      <input type="text" required placeholder={exemplo} aria-label={`${rotulo}: nome`} value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} />
      <input type="text" placeholder="Base legal (ex.: NR-18)" aria-label={`${rotulo}: base legal`} value={d.base_legal} onChange={(e) => setD({ ...d, base_legal: e.target.value })} />
      <label className="check">Validade <input type="number" min="1" max="120" required className="curto" aria-label={`${rotulo}: validade em meses`} value={d.meses} onChange={(e) => setD({ ...d, meses: e.target.value })} /> meses</label>
      <button className="pri">{rotulo}</button>
    </form>
  )
}

// Popup para editar nome, base legal e validade de uma exigência / documento
function EditarDocumento({ tipo, onFechar, onSalvar }) {
  const [d, setD] = useState({ nome: '', base_legal: '', meses: 12, aviso1: '', aviso2: '', aviso3: '' })
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { if (tipo) setD({ nome: tipo.nome, base_legal: tipo.base_legal ?? '', meses: tipo.meses, aviso1: tipo.aviso1 ?? '', aviso2: tipo.aviso2 ?? '', aviso3: tipo.aviso3 ?? '' }) }, [tipo])
  return (
    <Dialogo aberto={Boolean(tipo)} onFechar={onFechar} titulo={tipo?.alvo === 'obra' ? 'Editar documento de obra' : 'Editar exigência'}>
      <form className="form" onSubmit={async (e) => { e.preventDefault(); setSalvando(true); await onSalvar(d); setSalvando(false) }}>
        <label>Nome<input type="text" required value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} /></label>
        <label>Base legal<input type="text" placeholder="Ex.: NR-18" value={d.base_legal} onChange={(e) => setD({ ...d, base_legal: e.target.value })} /></label>
        <label>Validade (meses)<input type="number" min="1" max="120" required value={d.meses} onChange={(e) => setD({ ...d, meses: e.target.value })} /></label>
        <fieldset className="avisos-editar"><legend>Avisos antes do vencimento (dias)</legend>
          {['aviso1', 'aviso2', 'aviso3'].map((k, n) => (
            <label key={k}>{n + 1}º aviso<input type="number" min="1" max="365" placeholder="sem aviso" value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>
          ))}
        </fieldset>
        <p className="mut peq">Mudar a validade vale para os próximos registros. Os vencimentos já lançados não mudam.</p>
        <div className="acts">
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Dialogo>
  )
}
