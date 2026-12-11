import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useAuth } from '../auth'
import { Dialogo, Pill, RegistroDialogo } from '../componentes'
import { GraficoMeses, GraficoSituacao, GraficoTipos } from '../Graficos'
import Evolucao from '../Evolucao'
import { dataBR, hojeISO, quando, traduzErro } from '../lib'
import {
  IconUsers, IconAlertOctagon, IconAlertTriangle, IconCalendarTime, IconBuilding, IconBuildingCommunity,
  IconBuildingSkyscraper, IconFileAlert, IconClockExclamation, IconFileUnknown, IconAdjustmentsHorizontal,
  IconUserX, IconUserCheck, IconChecklist, IconFileX, IconChevronDown, IconChartDonut, IconChartBar, IconChartBarPopular, IconArrowUp, IconArrowDown,
} from '@tabler/icons-react'

const ALVO_TXT = { colaborador: 'Colaborador', obra: 'Obra', equipamento: 'Equipamento', empresa: 'Empresa' }
const LIMITE = 8

// Os painéis que cada usuário pode mostrar ou esconder (a escolha fica no perfil)
// Gráficos começam desligados para a contratada (ela liga em Personalizar painel; fica salvo como "mostrar:<id>")
const GRAFICOS = ['g_situacao', 'g_meses', 'g_tipos']
const PAINEIS = [
  { id: 'impedidos', nome: 'Impedidos de trabalhar (o que falta para liberar)' },
  { id: 'aprovacoes', nome: 'Aguardando aprovação', gestao: true },
  { id: 'reprovados', nome: 'Envios reprovados', soContratada: true },
  { id: 'g_situacao', nome: 'Gráfico: situação dos documentos' },
  { id: 'g_meses', nome: 'Gráfico: vencimentos nos próximos 6 meses' },
  { id: 'g_tipos', nome: 'Gráfico: regularidade por tipo de documento' },
  { id: 'propria', nome: 'Empresa própria', interna: true },
  { id: 'terceiras', nome: 'Empresas terceiras', interna: true },
  { id: 'obras', nome: 'Obras', interna: true },
  { id: 'vencidos', nome: 'Documentos vencidos' },
  { id: 'proximos', nome: 'Próximos a vencer (até 30 dias)' },
  { id: 'pendentes', nome: 'Sem registro' },
]

// Pior situação de um conjunto de documentos → cor do painel/linha
function pior(lista) {
  if (lista.some((i) => i.situacao === 'venc')) return 'r'
  if (lista.some((i) => i.situacao === 'crit')) return 'o'
  if (lista.some((i) => i.situacao === 'pend')) return 'p'
  return 'g'
}
const RESUMO_COR = { r: 'Há documento vencido', o: 'Há documento vencendo em até 30 dias', p: 'Há documento sem registro', g: 'Tudo em dia' }

// Quadro do topo do Painel (modelo B: faixa colorida à esquerda e ícone no canto)
function Kpi({ cor, Icone, num, rotulo, para }) {
  const corpo = <>
    <Icone className="kpi-icone" size={22} stroke={1.75} aria-hidden="true" />
    <div className="num">{num}</div><small>{rotulo}</small>
  </>
  return para
    ? <Link to={para} className={`kpi kb ${cor}`}>{corpo}</Link>
    : <div className={`kpi kb ${cor}`}>{corpo}</div>
}

// Celular (até 600 px): os painéis principais aparecem primeiro e os demais ficam recolhidos
function useCelular() {
  const q = '(max-width: 600px)'
  const [sim, setSim] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const f = () => setSim(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return sim
}

// Moldura de um painel: faixa e ícone na cor da situação. No celular, painel não prioritário começa recolhido.
function Bloco({ cor, Icone, titulo, extra, children, prio = false, celular = false, ordem }) {
  const [aberto, setAberto] = useState(false)
  const recolhivel = celular && !prio
  const cab = <><Icone size={20} stroke={1.75} aria-hidden="true" /> {titulo}{extra && <span className="mut peq normal"> · {extra}</span>}</>
  return (
    <section className={`card bloco b-${cor}${prio ? ' prio' : ''}${recolhivel && !aberto ? ' recolhido' : ''}`} style={ordem === undefined ? undefined : { order: ordem }}>
      {recolhivel
        ? <h3><button type="button" className="bloco-abrir" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{cab}<IconChevronDown className="seta" size={18} aria-hidden="true" /></button></h3>
        : <h3>{cab}</h3>}
      {(!recolhivel || aberto) && children}
    </section>
  )
}

export default function Painel() {
  const { obrigacoes, obrigacoesTodas, aguardando, obras, carregando, naObra, recarregar, obraSel } = useDados()
  const { perfil, recarregarPerfil } = useAuth()
  const navegar = useNavigate()
  const [editando, setEditando] = useState(null)
  const [lista, setLista] = useState(null) // { titulo, itens } aberta a partir de um gráfico
  const [colabs, setColabs] = useState([])
  const [empresas, setEmpresas] = useState([])
  const [naoImpede, setNaoImpede] = useState(new Set()) // exigências marcadas como "não impede o trabalho"
  const [personalizando, setPersonalizando] = useState(false)
  const [serie, setSerie] = useState([])
  const celular = useCelular()
  const LIM = celular ? 5 : LIMITE

  useEffect(() => {
    Promise.all([
      supabase.from('colaboradores').select('id, obra_id, ativo'),
      supabase.from('empresas').select('id, nome, propria, ativa').order('nome'),
      supabase.from('tipos_documento').select('id, impede').eq('impede', false),
    ]).then(([c, e, t]) => { setColabs(c.data ?? []); setEmpresas(e.data ?? []); setNaoImpede(new Set((t.data ?? []).map((x) => x.id))) })
  }, [obrigacoes])

  const contratada = perfil?.papel === 'terceirizada'

  // Evolução do % em dia (foto diária no banco): conta inteira, ou a empresa da contratada
  useEffect(() => {
    if (obraSel !== 'todas' || !perfil) { setSerie([]); return }
    const desde = new Date(); desde.setDate(desde.getDate() - 90)
    let q = supabase.from('situacao_diaria').select('dia, total, em_dia').gte('dia', desde.toISOString().slice(0, 10)).order('dia')
    q = contratada ? q.eq('empresa_id', perfil.empresa_id) : q.is('empresa_id', null)
    q.then(({ data, error }) => setSerie(error ? [] : (data ?? []).map((r) => ({ dia: r.dia, pct: r.total ? Math.round((r.em_dia / r.total) * 100) : 100 }))))
  }, [obraSel, contratada, perfil])
  const verLista = !['tecnico', 'operador'].includes(perfil?.papel) // técnico e operador não têm a tela Documentos
  const salvos = perfil?.painel?.ocultos ?? []
  const ordemSalva = perfil?.painel?.ordem ?? []
  // Sem ordem salva: undefined mantém a ordem padrão (e no celular os prioritários sobem). Com ordem: posição na lista; novos vão para o fim.
  const pos = (id) => (ordemSalva.length ? (ordemSalva.includes(id) ? ordemSalva.indexOf(id) : 100 + PAINEIS.findIndex((p) => p.id === id)) : undefined)
  const ocultos = contratada
    ? [...salvos.filter((x) => !x.startsWith('mostrar:')), ...GRAFICOS.filter((g) => !salvos.includes(`mostrar:${g}`))]
    : salvos
  const gestao = ['admin', 'tecnico'].includes(perfil?.papel) // quem aprova documentos de contratadas
  const disponiveis = PAINEIS.filter((p) => !(p.interna && contratada) && !(p.gestao && !gestao) && !(p.soContratada && !contratada))
  const mostrar = (id) => disponiveis.some((p) => p.id === id) && !ocultos.includes(id)

  const itens = useMemo(() => obrigacoes.filter(naObra), [obrigacoes, naObra])
  const conta = (k) => itens.filter((i) => i.situacao === k).length
  const emDia = (lista) => (lista.length ? Math.round((lista.filter((i) => !['venc', 'pend'].includes(i.situacao)).length / lista.length) * 100) : 100)
  const qtdFuncionarios = colabs.filter((c) => c.ativo && (obraSel === 'todas' || c.obra_id === obraSel)).length
  const abrir = (alvo, id) => navegar(`/abrir?alvo=${alvo}&id=${id}`)

  // Listas com tudo (inclusive documentos de empresa), para baterem com os quadros do topo
  const vencidos = itens.filter((i) => i.situacao === 'venc').sort((a, b) => a.dias - b.dias)
  const proximos = itens.filter((i) => i.situacao === 'crit').sort((a, b) => a.dias - b.dias)
  const pend = itens.filter((i) => i.situacao === 'pend')

  // Impedidos de trabalhar: colaborador com alguma exigência da função marcada como "impede o trabalho" vencida ou sem registro
  // (documento enviado e ainda não aprovado não conta como válido)
  const impedidos = Object.values(itens.filter((i) => i.alvo === 'colaborador' && ['venc', 'pend'].includes(i.situacao) && !naoImpede.has(i.tipo_id))
    .reduce((acc, i) => {
      (acc[i.ref_id] ??= { id: i.ref_id, nome: i.ref_nome, docs: [] }).docs.push(i)
      return acc
    }, {}))
    .sort((a, b) => b.docs.length - a.docs.length || a.nome.localeCompare(b.nome))
  const liberados = Math.max(qtdFuncionarios - impedidos.length, 0)
  const motivo = (i) => `${i.tipo_nome} ${i.analise === 'pendente' ? 'em análise' : i.situacao === 'venc' ? 'vencido' : 'sem registro'}`

  // Aprovações pendentes (admin e técnico) e envios reprovados (contratada)
  const aprovar = aguardando.filter(naObra)
  const reprovados = (obrigacoesTodas ?? []).filter((i) => i.analise === 'reprovado').filter(naObra)

  const propria = empresas.find((e) => e.propria)
  const docsPropria = propria ? obrigacoes.filter((i) => i.alvo === 'empresa' && i.ref_id === propria.id)
    .sort((a, b) => (a.situacao === 'pend') - (b.situacao === 'pend') || (a.dias ?? 1e9) - (b.dias ?? 1e9)) : []

  // Terceiras e obras: tudo que é delas (documentos da empresa + dos colaboradores; da obra + de quem está nela)
  const resumo = (lista) => ({ cor: pior(lista), venc: lista.filter((i) => i.situacao === 'venc').length,
    crit: lista.filter((i) => i.situacao === 'crit').length, pend: lista.filter((i) => i.situacao === 'pend').length, total: lista.length, emDia: emDia(lista) })
  const ORDEM_COR = { r: 0, o: 1, p: 2, g: 3 }
  const terceiras = empresas.filter((e) => !e.propria && e.ativa)
    .map((e) => ({ e, ...resumo(itens.filter((i) => i.empresa_id === e.id)) }))
    .sort((a, b) => ORDEM_COR[a.cor] - ORDEM_COR[b.cor] || a.emDia - b.emDia)
  const listaObras = obras.filter((o) => o.ativa && (obraSel === 'todas' || o.id === obraSel))
    .map((o) => ({ o, ...resumo(obrigacoes.filter((i) => i.obra_id === o.id)) }))
    .sort((a, b) => ORDEM_COR[a.cor] - ORDEM_COR[b.cor] || a.emDia - b.emDia)
  const corGrupo = (lista) => (lista.length ? ['r', 'o', 'p', 'g'][Math.min(...lista.map((x) => ORDEM_COR[x.cor]))] : 'g')

  if (carregando) return <p className="mut">Carregando…</p>

  const verTodos = (situacao, n) => n > LIM && (verLista
    ? <p className="ver-todos"><Link to={`/documentos?situacao=${situacao}`}>Ver todos ({n})</Link></p>
    : <p className="mut peq">E mais {n - LIM}. Veja em Gestão de documentos.</p>)

  const Contagem = ({ r }) => (
    <span className="contagem">
      {r.venc > 0 && <span className="venc">{r.venc} vencido{r.venc === 1 ? '' : 's'}</span>}
      {r.crit > 0 && <span className="crit">{r.crit} em até 30 dias</span>}
      {r.pend > 0 && <span className="pend">{r.pend} sem registro</span>}
      {!r.venc && !r.crit && !r.pend && <span className="ok">{r.total ? 'em dia' : 'sem exigências'}</span>}
    </span>
  )

  return (
    <>
      <div className="painel-topo">
        <div>
          <h2>{emDia(itens)}% dos documentos em dia</h2>
          <p className="sub">{itens.length} obrigações monitoradas · situação em {dataBR(hojeISO())}</p>
        </div>
        <Evolucao serie={serie} />
        <button className="sm" onClick={() => setPersonalizando(true)}><IconAdjustmentsHorizontal size={18} stroke={1.75} aria-hidden="true" /> Personalizar painel</button>
      </div>

      <div className="kpis kpis-b">
        <Kpi cor="azul" Icone={impedidos.length ? IconUsers : IconUserCheck} num={<>{liberados}<span className="num-de"> de {qtdFuncionarios}</span></>} rotulo="Funcionários liberados hoje" para="/cadastros/equipe" />
        <Kpi cor="r" Icone={IconAlertOctagon} num={conta('venc')} rotulo="Documentos vencidos" para={verLista && '/documentos?situacao=venc'} />
        <Kpi cor="o" Icone={IconAlertTriangle} num={conta('crit')} rotulo="Vencem em até 30 dias" para={verLista && '/documentos?situacao=crit'} />
        <Kpi cor="n" Icone={IconCalendarTime} num={conta('aten')} rotulo="Vencem entre 31 e 90 dias" para={verLista && '/documentos?situacao=aten'} />
      </div>

      <div className="blocos">
        {mostrar('impedidos') && (
          <Bloco ordem={pos('impedidos')} celular={celular} cor={impedidos.length ? 'r' : 'g'} Icone={impedidos.length ? IconUserX : IconUserCheck}
            prio titulo={contratada ? 'O que falta para liberar sua equipe' : 'Impedidos de trabalhar'} extra={`${impedidos.length}`}>
            {impedidos.length === 0 ? <p className="vazio">Todos os funcionários estão liberados.</p> : (
              <ul className="linhas">
                {impedidos.slice(0, LIM).map((c) => (
                  <li key={c.id} className="l-r"><button type="button" onClick={() => abrir('colaborador', c.id)}>
                    <span><b>{c.nome}</b><br /><span className="motivos">{c.docs.map(motivo).join(' · ')}</span></span>
                    <span className="dir-txt mut">{c.docs.length} {c.docs.length === 1 ? 'pendência' : 'pendências'}</span>
                  </button></li>
                ))}
              </ul>
            )}
            {impedidos.length > LIM && <p className="ver-todos"><Link to="/cadastros/equipe">Ver todos ({impedidos.length})</Link></p>}
          </Bloco>
        )}

        {mostrar('aprovacoes') && aprovar.length > 0 && (
          <Bloco ordem={pos('aprovacoes')} celular={celular} cor="azul" Icone={IconChecklist} prio titulo="Aguardando sua aprovação" extra={`${aprovar.length}`}>
            <ul className="linhas">
              {aprovar.slice(0, LIM).map((i) => (
                <li key={i.tipo_id + i.ref_id} className="com-acao">
                  <button type="button" onClick={() => abrir(i.alvo, i.ref_id)}>
                    <span><b>{i.ref_nome}</b><br /><span className="mut">{ALVO_TXT[i.alvo]} · {i.tipo_nome}</span></span>
                  </button>
                  <button className="sm" onClick={() => navegar('/cadastros/aprovacoes')}>Analisar</button>
                </li>
              ))}
            </ul>
            {aprovar.length > LIM && <p className="ver-todos"><Link to="/cadastros/aprovacoes">Ver todos ({aprovar.length})</Link></p>}
          </Bloco>
        )}

        {mostrar('g_situacao') && itens.length > 0 && (
          <Bloco ordem={pos('g_situacao')} celular={celular} cor="azul" Icone={IconChartDonut} titulo="Situação dos documentos">
            <GraficoSituacao itens={itens} onAbrir={(titulo, l) => setLista({ titulo, itens: l })} />
          </Bloco>
        )}
        {mostrar('g_meses') && itens.length > 0 && (
          <Bloco ordem={pos('g_meses')} celular={celular} cor="azul" Icone={IconChartBar} titulo="Vencimentos nos próximos 6 meses">
            <GraficoMeses itens={itens} onAbrir={(titulo, l) => setLista({ titulo, itens: l })} />
          </Bloco>
        )}
        {mostrar('g_tipos') && itens.length > 0 && (
          <Bloco ordem={pos('g_tipos')} celular={celular} cor="azul" Icone={IconChartBarPopular} titulo="Regularidade por tipo de documento">
            <GraficoTipos itens={itens} onAbrir={(titulo, l) => setLista({ titulo, itens: l })} />
          </Bloco>
        )}

        {mostrar('reprovados') && reprovados.length > 0 && (
          <Bloco ordem={pos('reprovados')} celular={celular} cor="r" Icone={IconFileX} prio titulo="Envios reprovados" extra={`${reprovados.length}`}>
            <ul className="linhas">
              {reprovados.slice(0, LIM).map((i) => (
                <li key={i.tipo_id + i.ref_id} className="com-acao">
                  <button type="button" onClick={() => abrir(i.alvo, i.ref_id)}>
                    <span><b>{i.ref_nome}</b> · {i.tipo_nome}<br /><span className="motivos">Motivo: {i.analise_motivo || 'não informado'}</span></span>
                  </button>
                  <button className="sm" onClick={() => setEditando(i)}>Enviar de novo</button>
                </li>
              ))}
            </ul>
          </Bloco>
        )}
        {mostrar('propria') && propria && (
          <Bloco ordem={pos('propria')} celular={celular} cor={pior(docsPropria)} Icone={IconBuilding} titulo={propria.nome} extra="sua empresa">
            <p className={`resumo-bloco b-txt-${pior(docsPropria)}`}>{RESUMO_COR[pior(docsPropria)]}</p>
            {docsPropria.length === 0 ? <p className="vazio">Nenhum documento exigido.</p> : (
              <ul className="linhas">
                {docsPropria.slice(0, LIM).map((i) => (
                  <li key={i.tipo_id}><button type="button" onClick={() => abrir('empresa', propria.id)}>
                    <span><b>{i.tipo_nome}</b></span>
                    <span className={`dir-txt ${i.situacao}`}>{i.situacao === 'pend' ? 'sem registro' : i.situacao === 'venc' ? `venceu ${quando(i.dias)}` : `vence ${quando(i.dias)}`}{i.vencimento && <><br /><span className="mut">{dataBR(i.vencimento)}</span></>}</span>
                  </button></li>
                ))}
              </ul>
            )}
            {docsPropria.length > LIM && <p className="ver-todos"><button type="button" className="link" onClick={() => abrir('empresa', propria.id)}>Ver todos ({docsPropria.length})</button></p>}
          </Bloco>
        )}

        {mostrar('terceiras') && (
          <Bloco ordem={pos('terceiras')} celular={celular} cor={corGrupo(terceiras)} Icone={IconBuildingCommunity} titulo="Empresas terceiras" extra={`${terceiras.length}`}>
            {terceiras.length === 0 ? <p className="vazio">Nenhuma empresa terceira ativa.</p> : (
              <ul className="linhas">
                {terceiras.slice(0, LIM).map((r) => (
                  <li key={r.e.id} className={`l-${r.cor}`}><button type="button" onClick={() => abrir('empresa', r.e.id)}>
                    <span><b>{r.e.nome}</b><br /><Contagem r={r} /></span>
                    <span className="dir-txt"><b>{r.emDia}%</b><br /><span className="mut">em dia</span></span>
                  </button></li>
                ))}
              </ul>
            )}
            {terceiras.length > LIM && <p className="ver-todos"><Link to="/cadastros/empresas">Ver todas ({terceiras.length})</Link></p>}
          </Bloco>
        )}

        {mostrar('obras') && (
          <Bloco ordem={pos('obras')} celular={celular} cor={corGrupo(listaObras)} Icone={IconBuildingSkyscraper} titulo="Obras" extra={`${listaObras.length} em andamento`}>
            {listaObras.length === 0 ? <p className="vazio">Nenhuma obra em andamento.</p> : (
              <ul className="linhas">
                {listaObras.slice(0, LIM).map((r) => (
                  <li key={r.o.id} className={`l-${r.cor}`}><button type="button" onClick={() => abrir('obra', r.o.id)}>
                    <span><b>{r.o.nome}</b><br /><Contagem r={r} /></span>
                    <span className="dir-txt"><b>{r.emDia}%</b><br /><span className="mut">em dia</span></span>
                  </button></li>
                ))}
              </ul>
            )}
            {listaObras.length > LIM && <p className="ver-todos"><Link to="/cadastros/obras">Ver todas ({listaObras.length})</Link></p>}
          </Bloco>
        )}

        {mostrar('vencidos') && (
          <Bloco ordem={pos('vencidos')} celular={celular} cor="r" Icone={IconFileAlert} prio titulo="Documentos vencidos" extra={`${vencidos.length}`}>
            {vencidos.length === 0 ? <p className="vazio">Nenhum documento vencido.</p> : (
              <ul className="linhas">
                {vencidos.slice(0, LIM).map((i) => (
                  <li key={i.tipo_id + i.ref_id} className="com-acao">
                    <button type="button" onClick={() => abrir(i.alvo, i.ref_id)}>
                      <span><b>{i.ref_nome}</b><br /><span className="mut">{ALVO_TXT[i.alvo]} · {i.tipo_nome}</span></span>
                      <span className="dir-txt venc"><b>{dataBR(i.vencimento)}</b><br />venceu {quando(i.dias)}</span>
                    </button>
                    <button className="sm" onClick={() => setEditando(i)}>Renovar</button>
                  </li>
                ))}
              </ul>
            )}
            {verTodos('venc', vencidos.length)}
          </Bloco>
        )}

        {mostrar('proximos') && (
          <Bloco ordem={pos('proximos')} celular={celular} cor="o" Icone={IconClockExclamation} titulo="Próximos a vencer" extra={`até 30 dias · ${proximos.length}`}>
            {proximos.length === 0 ? <p className="vazio">Nada vence nos próximos 30 dias.</p> : (
              <ul className="linhas">
                {proximos.slice(0, LIM).map((i) => (
                  <li key={i.tipo_id + i.ref_id} className="com-acao">
                    <button type="button" onClick={() => abrir(i.alvo, i.ref_id)}>
                      <span><b>{i.ref_nome}</b><br /><span className="mut">{ALVO_TXT[i.alvo]} · {i.tipo_nome}</span></span>
                      <span className="dir-txt crit"><b>{dataBR(i.vencimento)}</b><br />vence {quando(i.dias)}</span>
                    </button>
                    <button className="sm" onClick={() => setEditando(i)}>Renovar</button>
                  </li>
                ))}
              </ul>
            )}
            {verTodos('crit', proximos.length)}
          </Bloco>
        )}

        {mostrar('pendentes') && (
          <Bloco ordem={pos('pendentes')} celular={celular} cor="p" Icone={IconFileUnknown} titulo="Sem registro" extra={`${pend.length}`}>
            {pend.length === 0 ? <p className="vazio">Tudo registrado.</p> : (
              <ul className="linhas">
                {pend.slice(0, LIM).map((i) => (
                  <li key={i.tipo_id + i.ref_id} className="com-acao">
                    <button type="button" onClick={() => abrir(i.alvo, i.ref_id)}>
                      <span><b>{i.ref_nome}</b><br /><span className="mut">{ALVO_TXT[i.alvo]} · {i.tipo_nome}</span></span>
                    </button>
                    <button className="sm" onClick={() => setEditando(i)}>Registrar</button>
                  </li>
                ))}
              </ul>
            )}
            {verTodos('pend', pend.length)}
          </Bloco>
        )}
      </div>

      {disponiveis.every((p) => !mostrar(p.id)) && (
        <p className="vazio card">Todos os painéis estão escondidos. Use <b>Personalizar painel</b> para escolher o que aparece.</p>
      )}

      <Dialogo aberto={Boolean(lista)} onFechar={() => setLista(null)} titulo={lista ? `${lista.titulo} · ${lista.itens.length}` : ''}>
        <ul className="g-lista">
          {(lista?.itens ?? []).slice().sort((a, b) => (a.dias ?? 9e9) - (b.dias ?? 9e9)).map((i) => (
            <li key={i.tipo_id + i.ref_id}><button type="button" onClick={() => { setLista(null); abrir(i.alvo, i.ref_id) }}>
              <span><b>{i.ref_nome}</b><br /><span className="mut peq">{ALVO_TXT[i.alvo]} · {i.tipo_nome}{i.vencimento ? ` · vence ${dataBR(i.vencimento)}` : ''}</span></span>
              <Pill s={i.situacao} />
            </button></li>
          ))}
        </ul>
        <div className="acts"><button type="button" onClick={() => setLista(null)}>Fechar</button></div>
      </Dialogo>
      <Personalizar contratada={contratada} aberto={personalizando} paineis={disponiveis} ocultos={ocultos} ordem={ordemSalva}
        onFechar={() => setPersonalizando(false)} onSalvo={() => { setPersonalizando(false); recarregarPerfil() }} />
      <RegistroDialogo item={editando} onFechar={() => setEditando(null)} onSalvo={recarregar} />
    </>
  )
}

// Janela para escolher quais painéis aparecem (salva no perfil do usuário)
function Personalizar({ aberto, paineis, ocultos, ordem, onFechar, onSalvo, contratada }) {
  const ordenar = (lista) => {
    if (!ordem?.length) return lista
    const p = (x) => (ordem.includes(x.id) ? ordem.indexOf(x.id) : 100 + PAINEIS.findIndex((y) => y.id === x.id))
    return [...lista].sort((a, b) => p(a) - p(b))
  }
  const [esconder, setEsconder] = useState(ocultos)
  const [itens, setItens] = useState(() => ordenar(paineis))
  const [mudouOrdem, setMudouOrdem] = useState(false)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { if (aberto) { setEsconder(ocultos); setItens(ordenar(paineis)); setMudouOrdem(false); setErro('') } }, [aberto]) // eslint-disable-line react-hooks/exhaustive-deps

  const alternar = (id) => setEsconder((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
  const mover = (k, d) => setItens((l) => {
    const n = [...l]; [n[k], n[k + d]] = [n[k + d], n[k]]; return n
  })
  function subirDescer(k, d) { mover(k, d); setMudouOrdem(true) }
  function restaurar() { setItens([...paineis]); setMudouOrdem('padrao') }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    const lista = contratada ? [...esconder, ...GRAFICOS.filter((g) => !esconder.includes(g)).map((g) => `mostrar:${g}`)] : esconder
    const novaOrdem = mudouOrdem === 'padrao' ? [] : mudouOrdem ? itens.map((x) => x.id) : (ordem ?? [])
    const { error } = await supabase.rpc('salvar_painel', { p_ocultos: lista, p_ordem: novaOrdem })
    setSalvando(false)
    if (error) return setErro(traduzErro(error))
    onSalvo()
  }

  return (
    <Dialogo aberto={aberto} onFechar={onFechar} titulo="Personalizar painel">
      <form className="form" onSubmit={salvar}>
        <p className="mut peq">Marque os painéis que você quer ver e use as setas para mudar a ordem. Os 4 quadros do topo aparecem sempre. A escolha vale para o seu usuário em qualquer aparelho.</p>
        <ul className="lista-painel">
          {itens.map((p, k) => (
            <li key={p.id} className="linha-painel">
              <label className="check"><input type="checkbox" checked={!esconder.includes(p.id)} onChange={() => alternar(p.id)} /> {p.nome}</label>
              <span className="setas">
                <button type="button" className="sm" disabled={k === 0} onClick={() => subirDescer(k, -1)} aria-label={`Subir ${p.nome}`} title="Subir"><IconArrowUp size={16} aria-hidden="true" /></button>
                <button type="button" className="sm" disabled={k === itens.length - 1} onClick={() => subirDescer(k, 1)} aria-label={`Descer ${p.nome}`} title="Descer"><IconArrowDown size={16} aria-hidden="true" /></button>
              </span>
            </li>
          ))}
        </ul>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acts">
          <button type="button" className="link" onClick={restaurar} style={{ marginRight: 'auto' }}>Restaurar ordem padrão</button>
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Dialogo>
  )
}
