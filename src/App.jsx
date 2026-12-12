import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth'
import { DadosProvider, useDados } from './dados'
import { configurado } from './supabase'
import { PAPEL, bloqueioDaConta, diasRestantes, temModulo, urlLogo } from './lib'
import { Entrar, EsqueciSenha, DefinirSenha, AcessoPendente, Moldura, CriarConta, AssinaturaBloqueada } from './paginas/Acesso'
import Painel from './paginas/Painel'
import Documentos from './paginas/Documentos'
import Equipe from './paginas/Equipe'
import Cadastros from './paginas/Cadastros'
import Matriz from './paginas/Matriz'
import Usuarios from './paginas/Usuarios'
import Conta from './paginas/Conta'
import Plataforma from './paginas/Plataforma'
import Relatorio from './paginas/Relatorio'
import Historico from './paginas/Historico'
import Aprovacoes from './paginas/Aprovacoes'
import Acessos from './paginas/Acessos'
import Leituras from './paginas/Leituras'
import PaginaCrachas from './paginas/PaginaCrachas'
import Avisos from './Avisos'
import AceiteLegal from './AceiteLegal'
import CompletarEmpresa from './CompletarEmpresa'
import MinhaEmpresa from './paginas/MinhaEmpresa'
import Legal, { LinksLegais } from './paginas/Legal'
import Cracha from './paginas/Cracha'
import { useTema } from './tema'
import { IconLayoutDashboard, IconFiles, IconFolders, IconTable, IconUsers, IconBuilding, IconIdBadge2, IconBuildingSkyscraper, IconCrane, IconWorld, IconBriefcase, IconCalendarTime, IconReportAnalytics, IconHistory, IconClipboardList, IconChecklist, IconLogin, IconId, IconMenu2, IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconLogout, IconX, IconChevronDown } from '@tabler/icons-react'

const MENU = [
  { to: '/', icone: IconLayoutDashboard, rotulo: 'Painel', papeis: ['admin', 'tecnico', 'operador', 'terceirizada'], end: true },
  { to: '/cadastros', icone: IconFolders, rotulo: 'Cadastros', papeis: ['admin'] },
  // Técnico e contratada usam as mesmas telas só para cuidar dos documentos
  { to: '/cadastros', icone: IconFolders, rotulo: 'Gestão de documentos', papeis: ['tecnico', 'operador', 'terceirizada'] },
  { to: '/matriz', icone: IconTable, rotulo: 'Matrizes e prazos', papeis: ['admin', 'tecnico'] },
  { to: '/usuarios', icone: IconUsers, rotulo: 'Usuários', papeis: ['admin'] },
  { to: '/relatorios', icone: IconReportAnalytics, rotulo: 'Relatórios', papeis: ['admin', 'tecnico', 'operador', 'terceirizada'] },
  // Lista geral de documentos (técnico e operador consultam por Gestão de documentos)
  { to: '/documentos', icone: IconFiles, rotulo: 'Consulta documentos', papeis: ['admin', 'terceirizada'] },
]

// Abas do submenu Matrizes e prazos
const SUBMENU_MATRIZ = [
  { to: '/matriz/funcao', icone: IconBriefcase, rotulo: 'Função' },
  { to: '/matriz/obra', icone: IconBuildingSkyscraper, rotulo: 'Documentos de obra' },
  { to: '/matriz/prazos', icone: IconCalendarTime, rotulo: 'Prazos e avisos' },
]

// Abas da tela Crachás (módulo adicional; admin e técnico)
const SUBMENU_CRACHAS = [
  { to: '/crachas', icone: IconId, rotulo: 'Imprimir crachás', end: true },
  { to: '/crachas/leituras', icone: IconHistory, rotulo: 'Leituras do crachá' },
]

// Abas do submenu Relatórios (histórico: só administrador e técnico)
const SUBMENU_RELATORIOS = [
  { to: '/relatorios', icone: IconClipboardList, rotulo: 'Fiscalização e auditoria', end: true },
  { to: '/relatorios/historico', icone: IconHistory, rotulo: 'Histórico de alterações' },
  { to: '/relatorios/acessos', icone: IconLogin, rotulo: 'Registro de acessos', papeis: ['admin'] },
]

// Abas do submenu Cadastros
const SUBMENU_CADASTROS = [
  { to: '/cadastros/empresas', icone: IconBuilding, rotulo: 'Empresas', papeis: ['admin', 'tecnico', 'operador'] },
  { to: '/cadastros/equipe', icone: IconIdBadge2, rotulo: 'Equipe', papeis: ['admin', 'tecnico', 'operador', 'terceirizada'] },
  { to: '/cadastros/minha-empresa', icone: IconBuilding, rotulo: 'Minha empresa', papeis: ['terceirizada'] },
  { to: '/cadastros/obras', icone: IconBuildingSkyscraper, rotulo: 'Obras', papeis: ['admin', 'tecnico', 'operador'] },
  { to: '/cadastros/equipamentos', icone: IconCrane, rotulo: 'Equipamentos', papeis: ['admin', 'tecnico', 'operador'] },
  { to: '/cadastros/aprovacoes', icone: IconChecklist, rotulo: 'Aprovações', papeis: ['admin', 'tecnico'], contador: true },
]

// Barreira: exige login + perfil ativo (+ papel, quando informado)
function Protegida({ papeis }) {
  const { sessao, perfil } = useAuth()
  const { pathname } = useLocation()
  if (sessao === undefined || (sessao && !perfil)) return <Moldura titulo="Carregando…" />
  if (!sessao) {
    // Volta para cá depois do login (ex.: link de um documento no e-mail de aviso)
    if (pathname !== '/') try { sessionStorage.setItem('voltarPara', pathname + window.location.search) } catch { /* sem storage */ }
    return <Navigate to="/entrar" replace />
  }
  if (!perfil.ativo || !perfil.papel) return <AcessoPendente />
  // Assinatura: teste vencido, inadimplente ou cancelada bloqueia (o admin ainda acessa Minha conta;
  // o dono da plataforma nunca é bloqueado)
  if (!papeis && !perfil.dono) {
    const motivo = bloqueioDaConta(perfil.contas)
    if (motivo && !(perfil.papel === 'admin' && pathname === '/conta')) return <AssinaturaBloqueada motivo={motivo} />
  }
  if (papeis && !papeis.includes(perfil.papel)) return <Navigate to="/" replace />
  return <Outlet />
}

// Link direto para os documentos de um item: /abrir?alvo=colaborador&id=...
// (usado pelo sininho e pelo e-mail de avisos); abre a aba certa com o popup aberto
function Abrir() {
  const { perfil } = useAuth()
  const p = new URLSearchParams(window.location.search)
  const alvo = p.get('alvo'), id = p.get('id')
  const aba = { colaborador: '/cadastros/equipe', obra: '/cadastros/obras', equipamento: '/cadastros/equipamentos', empresa: '/cadastros/empresas' }[alvo]
  if (!aba || !id) return <Navigate to="/" replace />
  if (perfil?.papel === 'terceirizada' && alvo === 'empresa') return <Navigate to="/documentos" replace />
  return <Navigate to={`${aba}?docs=${encodeURIComponent(id)}`} replace />
}

// Menu Cadastros / Gestão de documentos abre na primeira aba do perfil
function PrimeiraAba() {
  const { perfil } = useAuth()
  const aba = SUBMENU_CADASTROS.find((m) => m.papeis.includes(perfil?.papel))
  return <Navigate to={aba?.to ?? '/cadastros/equipe'} replace />
}

// Área da DocUpdate: só o dono da plataforma
function SoDono() {
  const { perfil } = useAuth()
  return perfil?.dono ? <Outlet /> : <Navigate to="/" replace />
}

function Moldura2() {
  const { perfil, sair } = useAuth()
  const { obras, obraSel, setObraSel, erro, aguardando } = useDados()
  const { tema, setTema, escuro } = useTema()
  const { pathname } = useLocation()
  const abas = SUBMENU_CADASTROS.filter((m) => m.papeis.includes(perfil.papel))
  const [recolhido, setRecolhido] = useState(() => { try { return localStorage.getItem('menu-recolhido') === 'sim' } catch { return false } })
  const [gaveta, setGaveta] = useState(false) // celular: menu aberto por cima
  useEffect(() => { setGaveta(false) }, [pathname])
  function alternarRecolhido() {
    const v = !recolhido
    setRecolhido(v)
    try { localStorage.setItem('menu-recolhido', v ? 'sim' : 'nao') } catch { /* sem armazenamento */ }
  }

  // Submenu de cada seção (aparece embaixo do item quando a seção está aberta)
  const filhos = (to) => {
    if (to === '/cadastros') return abas.length > 1 ? abas : []
    if (to === '/matriz') return SUBMENU_MATRIZ
    if (to === '/relatorios') return ['admin', 'tecnico'].includes(perfil.papel)
      ? SUBMENU_RELATORIOS.filter((m) => (!m.papeis || m.papeis.includes(perfil.papel)) && (!m.modulo || temModulo(perfil.contas, m.modulo))) : []
    if (to === '/crachas') return SUBMENU_CRACHAS
    return []
  }
  const itens = [
    ...MENU.filter((m) => m.papeis.includes(perfil.papel)),
    ...(['admin', 'tecnico'].includes(perfil.papel) && temModulo(perfil.contas, 'cracha') ? [{ to: '/crachas', icone: IconId, rotulo: 'Crachás', destaque: true }] : []),
  ]
  const secaoAtual = itens.find((m) => m.to !== '/' && pathname.startsWith(m.to))
  const subAtual = secaoAtual ? filhos(secaoAtual.to) : []
  const nomeConta = perfil.contas?.nome_fantasia || perfil.contas?.razao_social

  const Item = ({ m }) => {
    const sub = filhos(m.to)
    const aberto = secaoAtual?.to === m.to
    return (
      <li>
        <NavLink to={m.to} end={m.end} title={m.rotulo} className={m.destaque ? 'nav-cracha' : undefined}>
          <m.icone size={20} stroke={1.75} aria-hidden="true" /><span>{m.rotulo}</span>
        </NavLink>
        {aberto && sub.length > 0 && (
          <ul className="lat-sub">
            {sub.map((f) => (
              <li key={f.to}><NavLink to={f.to} end={f.end}><f.icone size={17} stroke={1.75} aria-hidden="true" /><span>{f.rotulo}</span>
                {f.contador && aguardando.length > 0 && <span className="contador">{aguardando.length}</span>}</NavLink></li>
            ))}
          </ul>
        )}
      </li>
    )
  }

  return (
    <div className={`casca${recolhido ? ' recolhido' : ''}${gaveta ? ' gaveta-aberta' : ''}`}>
      <aside className="lateral" aria-label="Menu principal">
        <div className="zebra" />
        <div className="lat-marca">
          {perfil.contas?.logo_path
            ? <div className="logo-cliente"><img src={urlLogo(perfil.contas.logo_path)} alt={nomeConta || 'Logo da empresa'} /></div>
            : <img className="logo-app" src={`${import.meta.env.BASE_URL}logo-docupdate-escuro.png`} alt="DocUpdate" />}
          <button type="button" className="lat-fechar" onClick={() => setGaveta(false)} aria-label="Fechar menu"><IconX size={22} aria-hidden="true" /></button>
        </div>
        <nav className="lat-nav">
          <ul>{itens.map((m) => <Item key={m.to + m.rotulo} m={m} />)}</ul>
          {perfil.dono && <ul className="lat-rodape"><li><NavLink to="/plataforma" className="nav-plataforma" title="Plataforma"><IconWorld size={20} stroke={1.75} aria-hidden="true" /><span>Plataforma</span></NavLink></li></ul>}
        </nav>
        <button type="button" className="lat-recolher" onClick={alternarRecolhido} aria-label={recolhido ? 'Abrir menu' : 'Recolher menu'} title={recolhido ? 'Abrir menu' : 'Recolher menu'}>
          {recolhido ? <IconLayoutSidebarLeftExpand size={20} aria-hidden="true" /> : <><IconLayoutSidebarLeftCollapse size={20} aria-hidden="true" /><span>Recolher menu</span></>}
        </button>
      </aside>
      <div className="fundo-gaveta" onClick={() => setGaveta(false)} aria-hidden="true" />

      <div className="conteudo">
        <header>
          <div className="zebra" />
          <div className="top">
            <button type="button" className="abrir-gaveta" onClick={() => setGaveta(true)} aria-label="Abrir menu"><IconMenu2 size={24} aria-hidden="true" /></button>
            <label className="sel-obra">
              <span>Obra</span>
              <select value={obraSel} onChange={(e) => setObraSel(e.target.value)}>
                <option value="todas">Todas as obras</option>
                {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
              </select>
            </label>
            <div className="top-dir">
              <Avisos />
              <details className="ajuda-menu">
                <summary className="ajuda" title="Ajuda: tutorial do DocUpdate" aria-label="Ajuda">?</summary>
                <div className="ajuda-painel" onClick={(e) => { if (e.target.closest('a')) e.currentTarget.parentElement.open = false }}>
                  <a href={`${import.meta.env.BASE_URL}tutorial/`} target="_blank" rel="noopener"><b>Tutorial interativo</b><span>As telas do app com a explicação de cada botão</span></a>
                  <a href={`${import.meta.env.BASE_URL}tutorial/Tutorial-DocUpdate.pdf`} download="Tutorial DocUpdate.pdf"><b>Baixar tutorial em PDF</b><span>Todas as funções, menus e processos para imprimir</span></a>
                </div>
              </details>
              <details className="usuario-menu">
                <summary title="Sua conta">
                  <span className="avatar" aria-hidden="true">{(perfil.nome || perfil.email || '?').trim()[0].toUpperCase()}</span>
                  <span className="quem"><b>{perfil.nome || perfil.email}</b><small>{PAPEL[perfil.papel]}{perfil.empresas?.nome ? ` · ${perfil.empresas.nome}` : ''}</small></span>
                  <IconChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className="usuario-painel">
                  {nomeConta && <p className="mut peq">{nomeConta}</p>}
                  {perfil.papel === 'admin' && <NavLink to="/conta" className="link-conta" title="Dados cadastrais e assinatura">Minha conta</NavLink>}
                  <label>Tema
                    <select value={tema} onChange={(e) => setTema(e.target.value)} aria-label="Tema da tela">
                      <option value="auto">Automático</option>
                      <option value="claro">Claro</option>
                      <option value="escuro">Escuro</option>
                    </select>
                  </label>
                  <button className="sm" onClick={sair}><IconLogout size={16} aria-hidden="true" /> Sair</button>
                </div>
              </details>
            </div>
          </div>
          {recolhido && subAtual.length > 0 && (
            <nav className="subnav" aria-label={secaoAtual.rotulo}>
              {subAtual.map((m) => <NavLink key={m.to} to={m.to} end={m.end}><m.icone size={17} stroke={1.75} aria-hidden="true" />{m.rotulo}{m.contador && aguardando.length > 0 && <span className="contador">{aguardando.length}</span>}</NavLink>)}
            </nav>
          )}
        </header>
        {perfil.contas?.situacao === 'teste' && perfil.contas?.teste_ate && (() => {
          const n = diasRestantes(perfil.contas.teste_ate)
          if (n == null || n < 0) return null
          return (
            <div className="faixa-teste" role="status">
              Teste grátis: {n === 0 ? 'termina hoje' : n === 1 ? 'falta 1 dia' : `faltam ${n} dias`} (até {perfil.contas.teste_ate.split('-').reverse().join('/')}).
              {perfil.papel === 'admin' && <> <NavLink to="/conta">Ver assinatura</NavLink></>}
            </div>
          )
        })()}
        <AceiteLegal />
        <CompletarEmpresa />
        <main>
          {erro && <p className="erro" role="alert">Falha ao carregar dados: {erro}</p>}
          <Outlet />
        </main>
        <footer className="rodape">
          <span>Desenvolvido por</span>
          <img src={`${import.meta.env.BASE_URL}${escuro ? 'logo-docupdate-escuro.png' : 'logo-docupdate.png'}`} alt="DocUpdate" height="36" />
        </footer>
        <LinksLegais />
      </div>
    </div>
  )
}

function AreaLogada() {
  return (
    <DadosProvider>
      <Moldura2 />
    </DadosProvider>
  )
}

export default function App() {
  if (!configurado)
    return (
      <Moldura titulo="Falta configurar o Supabase">
        <p>Crie o arquivo <code>.env</code> a partir de <code>.env.example</code> com a URL e a chave anon do seu projeto e reinicie o app.</p>
      </Moldura>
    )
  return (
    <AuthProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Routes>
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/esqueci-senha" element={<EsqueciSenha />} />
          <Route path="/definir-senha" element={<DefinirSenha />} />
          <Route path="/criar-conta" element={<CriarConta />} />
          <Route path="/cracha/:codigo" element={<Cracha />} />
          <Route path="/termos" element={<Legal doc="termos" />} />
          <Route path="/privacidade" element={<Legal doc="privacidade" />} />
          <Route path="/lgpd" element={<Legal doc="lgpd" />} />
          <Route element={<Protegida />}>
            <Route element={<AreaLogada />}>
              <Route path="/" element={<Painel />} />
              <Route path="/documentos" element={<Documentos />} />
              <Route path="/relatorios" element={<Relatorio />} />
              <Route path="/cadastros" element={<PrimeiraAba />} />
              <Route path="/abrir" element={<Abrir />} />
              <Route path="/cadastros/equipe" element={<Equipe />} />
              <Route element={<Protegida papeis={['terceirizada']} />}>
                <Route path="/cadastros/minha-empresa" element={<MinhaEmpresa />} />
              </Route>
              <Route path="/equipe" element={<Navigate to="/cadastros/equipe" replace />} />
              <Route element={<Protegida papeis={['admin', 'tecnico', 'operador']} />}>
                <Route path="/cadastros/equipamentos" element={<Cadastros secao="equipamentos" />} />
                {/* Técnico e operador veem obras e empresas só para atualizar documentos; criar/editar é do admin */}
                <Route path="/cadastros/obras" element={<Cadastros secao="obras" />} />
                <Route path="/cadastros/empresas" element={<Cadastros secao="empresas" />} />
              </Route>
              <Route element={<Protegida papeis={['admin', 'tecnico']} />}>
                <Route path="/relatorios/historico" element={<Historico />} />
                <Route path="/crachas" element={<PaginaCrachas />} />
                <Route path="/crachas/leituras" element={<Leituras />} />
                <Route path="/relatorios/leituras" element={<Navigate to="/crachas/leituras" replace />} />
                <Route path="/cadastros/aprovacoes" element={<Aprovacoes />} />
                <Route path="/matriz" element={<Navigate to="/matriz/funcao" replace />} />
                <Route path="/matriz/funcao" element={<Matriz secao="funcao" />} />
                <Route path="/matriz/obra" element={<Matriz secao="obra" />} />
                <Route path="/matriz/prazos" element={<Matriz secao="prazos" />} />
              </Route>
              <Route element={<Protegida papeis={['admin']} />}>
                <Route path="/conta" element={<Conta />} />
                <Route path="/usuarios" element={<Usuarios />} />
                <Route path="/relatorios/acessos" element={<Acessos />} />
              </Route>
              <Route element={<SoDono />}>
                <Route path="/plataforma" element={<Plataforma />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
