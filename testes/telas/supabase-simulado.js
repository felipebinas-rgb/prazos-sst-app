import { VERSAO } from '../../src/legal/empresa.js'
// Supabase simulado com a "Construtora Exemplo": usado pelos testes de telas e para gerar o tutorial. Nada vai para o servidor.
const hoje = new Date(); hoje.setHours(12, 0, 0, 0)
const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10) }
const dia = (n) => iso(new Date(hoje.getTime() + n * 864e5))
const menos = (isoV, meses) => { const d = new Date(isoV + 'T12:00:00'); d.setMonth(d.getMonth() - meses); return iso(d) }

const CONTA = 'conta-1'
const papel = (() => { try { return localStorage.getItem('tut-papel') || 'admin' } catch { return 'admin' } })()

const contas = [{ id: CONTA, razao_social: 'Construtora Exemplo Ltda', nome_fantasia: 'Construtora Exemplo', cnpj: '12.345.678/0001-95',
  situacao: 'ativa', teste_ate: null, plano: null, logo_path: null, modulos: ['cracha'], cidade: 'Curitiba', uf: 'PR', telefone: '(41) 3333-0000',
  cep: '80000-000', logradouro: 'Rua das Obras', numero: '100', bairro: 'Centro', email_financeiro: 'financeiro@exemplo.com.br',
  responsavel_nome: 'Ana Gestora', responsavel_email: 'ana@exemplo.com.br', inscricao_estadual: '', inscricao_municipal: '' }]
const empresas = [
  { id: 'emp-p', nome: 'Construtora Exemplo', cnpj: '12.345.678/0001-95', propria: true, ativa: true, conta_id: CONTA },
  { id: 'emp-a', nome: 'Alfa Elétrica Ltda', cnpj: '23.456.789/0001-10', propria: false, ativa: true, conta_id: CONTA,
    telefone: '(41) 3222-1000', email: 'contato@alfaeletrica.com.br', responsavel: 'Marcos Alfa', cep: '80010-000', logradouro: 'Rua das Flores', numero: '120', complemento: null, bairro: 'Centro', cidade: 'Curitiba', uf: 'PR' },
  { id: 'emp-b', nome: 'Beta Estruturas Ltda', cnpj: '34.567.890/0001-20', propria: false, ativa: true, conta_id: CONTA },
]
// Simula contratada com cadastro incompleto (janela obrigatória): localStorage 'tut-empresa-incompleta' = 'sim'
try { const x = localStorage.getItem('tut-empresa-incompleta'); if (x) Object.assign(empresas[1], { telefone: null, responsavel: null }, x === 'sem-cnpj' ? { cnpj: null } : {}) } catch { /* sem localStorage */ }
const obras = [
  { id: 'obra-1', nome: 'Residencial Aurora', endereco: 'Rua A, 10', ativa: true, conta_id: CONTA },
  { id: 'obra-2', nome: 'Galpão Logístico Norte', endereco: 'Rod. BR-277, km 5', ativa: true, conta_id: CONTA },
]
const empresa_obras = [{ empresa_id: 'emp-a', obra_id: 'obra-1' }, { empresa_id: 'emp-b', obra_id: 'obra-1' }, { empresa_id: 'emp-b', obra_id: 'obra-2' }]
const tipos_documento = [
  ['aso', 'ASO periódico', 'colaborador', 12, 'NR-7', 1], ['nr18', 'NR-18 Integração', 'colaborador', 12, 'NR-18', 2],
  ['nr35', 'NR-35 Trabalho em altura', 'colaborador', 24, 'NR-35', 3], ['nr10', 'NR-10 Básico', 'colaborador', 24, 'NR-10', 4],
  ['epi', 'Ficha de EPI', 'colaborador', 12, 'NR-6', 5],
  ['pcmso', 'PCMSO', 'obra', 12, 'NR-7', 1], ['pgr', 'PGR', 'obra', 24, 'NR-1 / NR-18', 2], ['ltcat', 'LTCAT', 'obra', 12, 'Lei 8.213/91, art. 58', 3],
  ['pgr_emp', 'PGR da empresa', 'empresa', 24, 'NR-1', 1], ['pcmso_emp', 'PCMSO da empresa', 'empresa', 12, 'NR-7', 2],
  ['nr12', 'Inspeção NR-12', 'equipamento', 12, 'NR-12', 1], ['art', 'ART de montagem', 'equipamento', 12, 'NR-18', 2],
].map(([id, nome, alvo, meses, base_legal, ordem]) => ({ id, nome, alvo, meses, base_legal, ordem, ativo: true, impede: id !== 'epi', aviso1: 60, aviso2: 30, aviso3: 7, conta_id: CONTA }))
const funcoes = ['Armador', 'Carpinteiro', 'Eletricista', 'Pedreiro', 'Servente', 'Técnico de segurança'].map((nome, i) => ({ id: 'f' + i, nome, conta_id: CONTA }))
const fid = (n) => funcoes.find((f) => f.nome === n).id
const M = { Armador: ['aso', 'nr18', 'nr35', 'epi'], Carpinteiro: ['aso', 'nr18', 'nr35', 'epi'], Eletricista: ['aso', 'nr10', 'nr35', 'epi'],
  Pedreiro: ['aso', 'nr18', 'epi'], Servente: ['aso', 'nr18', 'epi'], 'Técnico de segurança': ['aso', 'nr35'] }
const matriz = Object.entries(M).flatMap(([f, ts]) => ts.map((t) => ({ funcao_id: fid(f), tipo_id: t, conta_id: CONTA })))
const C = [
  ['Carlos Mendes', 'Armador', 'emp-p', 'obra-1', '529.982.247-25'], ['Juliana Rocha', 'Eletricista', 'emp-a', 'obra-1', '111.444.777-35'],
  ['Rafael Lima', 'Eletricista', 'emp-a', 'obra-1', ''], ['André Souza', 'Servente', 'emp-p', 'obra-1', ''],
  ['Marcos Pereira', 'Pedreiro', 'emp-p', 'obra-1', ''], ['Paulo Ribeiro', 'Carpinteiro', 'emp-b', 'obra-1', ''],
  ['Fernanda Alves', 'Técnico de segurança', 'emp-p', 'obra-1', ''], ['Lucas Martins', 'Armador', 'emp-b', 'obra-2', ''],
  ['Roberto Dias', 'Pedreiro', 'emp-p', 'obra-2', ''], ['Sérgio Costa', 'Servente', 'emp-b', 'obra-2', ''],
  ['Thiago Nunes', 'Carpinteiro', 'emp-p', 'obra-2', ''], ['Vinícius Moraes', 'Pedreiro', 'emp-p', 'obra-1', ''],
]
const colaboradores = C.map(([nome, f, e, o, cpf], i) => ({ id: 'col-' + i, nome, cpf, funcao_id: fid(f), funcoes: { nome: f }, empresa_id: e, obra_id: o, ativo: true, cracha_codigo: 'cracha' + String(i).padStart(27, '0'), conta_id: CONTA }))
colaboradores.push({ id: 'col-x', nome: 'João Antigo', cpf: '', funcao_id: fid('Servente'), funcoes: { nome: 'Servente' }, empresa_id: 'emp-p', obra_id: 'obra-1', ativo: false, conta_id: CONTA })
const equipamentos = [
  { id: 'eq-1', nome: 'Grua torre', obra_id: 'obra-1', ativo: true, conta_id: CONTA },
  { id: 'eq-2', nome: 'Betoneira 400 L', obra_id: 'obra-1', ativo: true, conta_id: CONTA },
  { id: 'eq-3', nome: 'Caminhão munck', obra_id: 'obra-2', ativo: true, conta_id: CONTA },
]
const equipamento_tipos = [['eq-1', 'nr12'], ['eq-1', 'art'], ['eq-2', 'nr12'], ['eq-3', 'nr12'], ['eq-3', 'art']].map(([equipamento_id, tipo_id]) => ({ equipamento_id, tipo_id, conta_id: CONTA }))
const obra_tipos = obras.flatMap((o) => ['pcmso', 'pgr', 'ltcat'].map((t) => ({ obra_id: o.id, tipo_id: t, conta_id: CONTA })))
const nao_aplica = [{ tipo_id: 'ltcat', ref_id: 'obra-2', motivo: 'Galpão sem agentes nocivos no inventário de riscos', conta_id: CONTA }]

// Registros: vencimentos espalhados para mostrar todas as situações
const OFF = [-5, 6, 19, 45, 120, 200, null, 300, 400, 250, -20, 80, 26, 500]
const registros = []
let k = 0
const reg = (tipo, alvo, ref, venc, empresa_id, extra = {}) => {
  const t = tipos_documento.find((x) => x.id === tipo)
  registros.push({ id: 'reg-' + registros.length, tipo_id: tipo, alvo, ref_id: ref, empresa_id, emissao: menos(venc, t.meses), vencimento: venc,
    responsavel: 'Clínica Exemplo', observacao: null, anexo_path: 'exemplo.pdf', status: 'aprovado', criado_em: new Date(hoje.getTime() - 86400e3 * (30 + k)).toISOString(), conta_id: CONTA, ...extra })
}
for (const c of colaboradores.filter((x) => x.ativo)) for (const t of M[c.funcoes.nome]) { const o = OFF[k++ % OFF.length]; if (o !== null) reg(t, 'colaborador', c.id, dia(o), c.empresa_id) }
for (const o of obras) for (const t of ['pcmso', 'pgr', 'ltcat']) { const d = OFF[k++ % OFF.length]; if (d !== null && !(o.id === 'obra-2' && t === 'ltcat')) reg(t, 'obra', o.id, dia(d ?? 100), null) }
for (const e of empresas) for (const t of e.propria ? ['pcmso', 'pgr', 'ltcat'] : ['pgr_emp', 'pcmso_emp']) reg(t, 'empresa', e.id, dia([150, 22, 340, 75, 260][k++ % 5]), e.id)
for (const q of equipamento_tipos) reg(q.tipo_id, 'equipamento', q.equipamento_id, dia([33, -3, 180, 95, 12][k++ % 5]), null)
// Envio da contratada reprovado (aparece no painel dela com o motivo)
reg('pgr_emp', 'empresa', 'emp-a', dia(365), 'emp-a', { status: 'reprovado', motivo_reprovacao: 'Documento sem a assinatura do responsável técnico', responsavel: 'Consultoria Alfa', criado_em: new Date(hoje.getTime() - 3600e3).toISOString() })
// Envios da contratada aguardando aprovação
reg('aso', 'colaborador', 'col-1', dia(360), 'emp-a', { status: 'pendente', responsavel: 'Dra. Marta (clínica)', criado_em: new Date(hoje.getTime() - 3600e3 * 5).toISOString() })
reg('nr35', 'colaborador', 'col-2', dia(720), 'emp-a', { status: 'pendente', responsavel: 'Instituto de Treinamento', criado_em: new Date(hoje.getTime() - 3600e3 * 2).toISOString() })

const profiles = [
  ['u-admin', 'Ana Gestora', 'ana@exemplo.com.br', 'admin', null], ['u-tec', 'Bruno Técnico', 'bruno@exemplo.com.br', 'tecnico', null],
  ['u-op', 'Carla Operadora', 'carla@exemplo.com.br', 'operador', null], ['u-terc', 'Diego Alfa', 'diego@alfaeletrica.com.br', 'terceirizada', 'emp-a'],
].map(([id, nome, email, p, empresa_id]) => ({ id, nome, email, papel: p, empresa_id, ativo: true, conta_id: CONTA, criado_em: '2026-11-02T10:00:00Z',
  painel: { ocultos: [] }, empresas: empresa_id ? { nome: empresas.find((e) => e.id === empresa_id).nome } : null,
  contas: { razao_social: contas[0].razao_social, nome_fantasia: contas[0].nome_fantasia, situacao: 'ativa', teste_ate: null, plano: null, logo_path: null, modulos: ['cracha'] } }))
const eu = profiles.find((p) => p.papel === papel)
const minhaEmpresa = eu.empresa_id

const tipo = (id) => tipos_documento.find((t) => t.id === id)
function obrigacoes() {
  const base = []
  for (const c of colaboradores.filter((x) => x.ativo)) for (const m of matriz.filter((x) => x.funcao_id === c.funcao_id)) base.push({ tipo_id: m.tipo_id, alvo: 'colaborador', ref_id: c.id, ref_nome: c.nome, obra_id: c.obra_id, empresa_id: c.empresa_id })
  if (papel !== 'terceirizada') for (const ot of obra_tipos) { const o = obras.find((x) => x.id === ot.obra_id); base.push({ tipo_id: ot.tipo_id, alvo: 'obra', ref_id: o.id, ref_nome: o.nome, obra_id: o.id, empresa_id: null }) }
  for (const et of equipamento_tipos) { const e = equipamentos.find((x) => x.id === et.equipamento_id); base.push({ tipo_id: et.tipo_id, alvo: 'equipamento', ref_id: e.id, ref_nome: e.nome, obra_id: e.obra_id, empresa_id: null }) }
  for (const e of empresas) for (const t of tipos_documento.filter((x) => x.alvo === (e.propria ? 'obra' : 'empresa'))) if (!e.propria || papel !== 'terceirizada') base.push({ tipo_id: t.id, alvo: 'empresa', ref_id: e.id, ref_nome: e.nome, obra_id: null, empresa_id: e.id })
  const vis = papel === 'terceirizada' ? base.filter((b) => b.empresa_id === minhaEmpresa) : base
  return vis.map((b) => {
    const t = tipo(b.tipo_id)
    const meus = registros.filter((r) => r.tipo_id === b.tipo_id && r.ref_id === b.ref_id)
    const u = meus.filter((r) => r.status === 'aprovado').sort((a, z) => z.emissao.localeCompare(a.emissao))[0]
    const e = [...meus].sort((a, z) => z.criado_em.localeCompare(a.criado_em))[0]
    const na = nao_aplica.find((n) => n.tipo_id === b.tipo_id && n.ref_id === b.ref_id)
    const dias = u ? Math.round((new Date(u.vencimento + 'T12:00:00') - hoje) / 864e5) : null
    const situacao = na ? 'na' : !u ? 'pend' : dias < 0 ? 'venc' : dias <= 30 ? 'crit' : dias <= 90 ? 'aten' : 'ok'
    return { ...b, tipo_nome: t.nome, base_legal: t.base_legal, meses: t.meses, registro_id: u?.id ?? null, emissao: u?.emissao ?? null, vencimento: u?.vencimento ?? null,
      responsavel: u?.responsavel ?? null, anexo_path: u?.anexo_path ?? null, dias, situacao, aviso1: t.aviso1, aviso2: t.aviso2, aviso3: t.aviso3,
      analise: e && e.status !== 'aprovado' ? e.status : null, analise_registro_id: e && e.status !== 'aprovado' ? e.id : null, analise_motivo: e && e.status === 'reprovado' ? e.motivo_reprovacao : null }
  })
}
const auditoria = [
  [1, 'Bruno Técnico', 'registros', 'incluiu', 'NR-35 Trabalho em altura · Carlos Mendes', { emissao: dia(-10), vencimento: dia(720), responsavel: 'Instituto de Treinamento', anexo: true }],
  [3, 'Ana Gestora', 'colaboradores', 'alterou', 'Marcos Pereira', { funcao_id: ['Servente', 'Pedreiro'] }],
  [26, 'Ana Gestora', 'tipos_documento', 'alterou', 'Ficha de EPI', { aviso1: [60, 15], aviso2: [30, 7], aviso3: [7, 3] }],
  [30, 'Bruno Técnico', 'nao_aplica', 'incluiu', 'LTCAT · Galpão Logístico Norte', { motivo: 'Galpão sem agentes nocivos no inventário de riscos' }],
  [50, 'Carla Operadora', 'colaboradores', 'incluiu', 'Thiago Nunes', { nome: 'Thiago Nunes', funcao_id: 'Carpinteiro', empresa_id: 'Construtora Exemplo', obra_id: 'Galpão Logístico Norte' }],
].map(([h, usuario_nome, tabela, acao, resumo, mudancas], i) => ({ id: i + 1, quando: new Date(hoje.getTime() - h * 3600e3).toISOString(), usuario_nome, tabela, acao, resumo, mudancas, conta_id: CONTA }))

// Aceites: tudo aceito (para não abrir a janela de aceite); localStorage 'tut-aceite' = 'nao' simula conta sem aceite.
const semAceite = (() => { try { return localStorage.getItem('tut-aceite') === 'nao' } catch { return false } })()
const aceites = semAceite ? [] : [{ tipo: 'termos', versao: VERSAO, usuario_id: profiles.find((p) => p.papel === 'admin').id }, ...profiles.map((p) => ({ tipo: 'aviso_privacidade', versao: VERSAO, usuario_id: p.id }))]

const UA = ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1']
const acessos = [[2, 0, '189.40.12.7', 0], [5, 1, '177.92.3.141', 1], [26, 0, '189.40.12.7', 0], [29, 2, '201.17.88.20', 0], [50, 3, '177.92.3.141', 1]]
  .map(([h, u, ip, n], i) => ({ id: i + 1, quando: new Date(hoje.getTime() - h * 3600e3).toISOString(), usuario_id: profiles[u].id, email: profiles[u].email, ip, navegador: UA[n], conta_id: CONTA }))
// Simula vários acessos do usuário atual (prazo para completar o cadastro): localStorage 'tut-acessos-extra' = N
try { for (let k = 0; k < Number(localStorage.getItem('tut-acessos-extra') || 0); k++) acessos.push({ id: 100 + k, quando: hoje.toISOString(), usuario_id: eu.id, email: eu.email, ip: '1.1.1.1', navegador: UA[0], conta_id: CONTA }) } catch { /* sem localStorage */ }

// Evolução diária do % em dia (dados de exemplo): 60 dias subindo de ~70% para ~81%
const situacao_diaria = []
for (let d = 59; d >= 0; d--) {
  const dt = new Date(hoje.getTime() - d * 864e5).toISOString().slice(0, 10)
  const pct = (base, ruido) => Math.round(base + ((59 - d) / 59) * 11 + Math.sin(d * 1.7) * ruido)
  situacao_diaria.push({ id: situacao_diaria.length + 1, dia: dt, empresa_id: null, total: 58, em_dia: Math.round((58 * pct(70, 1.5)) / 100), conta_id: CONTA })
  situacao_diaria.push({ id: situacao_diaria.length + 1, dia: dt, empresa_id: 'emp-a', total: 10, em_dia: Math.round((10 * pct(69, 2)) / 100), conta_id: CONTA })
}

// Leituras do crachá (exemplo): últimos 3 dias, entradas de manhã
const leituras_cracha = []
for (let d = 0; d < 3; d++) colaboradores.filter((c) => c.ativo).slice(0, 8).forEach((c, i) => leituras_cracha.push({
  id: leituras_cracha.length + 1, quando: new Date(hoje.getTime() - d * 864e5 - (10 + i) * 60e3 - 3 * 3600e3).toISOString(), nome: c.nome,
  resultado: i === 0 ? 'impedido' : 'liberado', obra_id: c.obra_id, lido_por_nome: d === 0 && i < 2 ? 'Fernanda Alves' : null,
  empresas: { nome: empresas.find((e) => e.id === c.empresa_id)?.nome }, conta_id: CONTA }))

const TAB = { contas, aceites, acessos, situacao_diaria, leituras_cracha, empresas, obras, empresa_obras, tipos_documento, funcoes, matriz, colaboradores, equipamentos, equipamento_tipos, obra_tipos, nao_aplica, registros, profiles, auditoria,
  planos: [], plataforma_config: [{ dias_teste: 7, conta_modelo: CONTA, modelo_salvo: null }], modelos_salvos: [{ id: 'piloto', nome: 'Piloto', criado_em: '2026-12-11T23:45:00Z' }] }
function linhas(nome) {
  if (nome === 'obrigacoes') return obrigacoes()
  let r = TAB[nome] ?? []
  if (papel === 'terceirizada') {
    if (nome === 'colaboradores') r = r.filter((c) => c.empresa_id === minhaEmpresa)
    if (nome === 'empresas') r = r.filter((e) => e.id === minhaEmpresa)
    if (nome === 'registros') r = r.filter((x) => x.empresa_id === minhaEmpresa)
  }
  return r
}
function consulta(nome) {
  const filtros = []
  let unico = false, contar = false, inserido = null
  const q = {
    select(_c, opt) { if (opt?.head) contar = true; return q }, order() { return q }, range() { return q }, limit() { return q }, in() { return q },
    gte() { return q }, lt() { return q }, lte() { return q }, neq() { return q }, not() { return q }, is(c, v) { filtros.push([c, v]); return q }, or() { return q },
    eq(c, v) { filtros.push([c, v]); return q }, single() { unico = true; return q }, maybeSingle() { unico = true; return q },
    insert(o) { inserido = o; return q }, update() { return q }, delete() { return q }, upsert() { return q },
    then(ok, erro) {
      // Inclusão: grava na tabela simulada (para a tela ver o item novo) e devolve o que foi incluído
      if (inserido) {
        const novos = (Array.isArray(inserido) ? inserido : [inserido]).map((o) => ({ id: `novo-${Math.random().toString(36).slice(2, 8)}`, conta_id: CONTA, ...(nome === 'colaboradores' ? { ativo: true, cracha_codigo: 'novo' + Math.random().toString(36).slice(2) } : {}), ...o }))
        if (TAB[nome]) TAB[nome].push(...novos)
        return Promise.resolve({ data: unico ? novos[0] : novos, error: null }).then(ok, erro)
      }
      let r = linhas(nome).filter((l) => filtros.every(([c, v]) => !(c in l) || l[c] === v))
      if (nome === 'profiles' && unico && filtros.some(([c]) => c === 'id')) r = [eu]
      const res = contar ? { data: null, count: r.length, error: null } : { data: unico ? (r[0] ?? null) : r, error: null }
      return Promise.resolve(res).then(ok, erro)
    },
  }
  return q
}
const semSessao = (() => { try { return localStorage.getItem('tut-sessao') === 'nao' } catch { return false } })()
const sessao = semSessao ? null : { user: { id: eu.id, email: eu.email }, access_token: 'x' }
export const urlInicial = { caminho: window.location.pathname, hash: '', busca: '' }
export const configurado = true
export const supabase = {
  from: consulta,
  rpc: async (n, a) => {
    if (n === 'consulta_cracha') {
      const c = colaboradores.find((x) => x.cracha_codigo === a?.p_codigo && x.ativo)
      if (!c) return { data: { situacao: 'invalido' }, error: null }
      const docs = obrigacoes().filter((o) => o.alvo === 'colaborador' && o.ref_id === c.id && o.situacao !== 'na')
      const imp = (id) => tipos_documento.find((t) => t.id === id)?.impede !== false
      const impedido = docs.some((o) => imp(o.tipo_id) && ['venc', 'pend'].includes(o.situacao))
      return { data: { situacao: impedido ? 'impedido' : 'liberado', nome: c.nome, funcao: c.funcoes.nome, empresa: empresas.find((e) => e.id === c.empresa_id)?.nome,
        obra: obras.find((o) => o.id === c.obra_id)?.nome, conta: contas[0].nome_fantasia, logo_path: null, consultado_em: new Date().toISOString(),
        detalhe: sessao ? docs.map((o) => ({ documento: o.tipo_nome, impede: imp(o.tipo_id), vencimento: o.vencimento, situacao: o.situacao === 'aten' ? 'ok' : o.situacao, em_analise: o.analise === 'pendente' })) : null }, error: null }
    }
    if (n === 'salvar_painel') { eu.painel = { ocultos: a.p_ocultos ?? [], ordem: a.p_ordem ?? eu.painel?.ordem ?? [] }; return { data: null, error: null } }
    if (n === 'excluir_colaborador') {
      const i = colaboradores.findIndex((x) => x.id === a?.p_id)
      if (i < 0 || colaboradores[i].ativo) return { data: null, error: { message: 'Desligue o colaborador antes de excluir.' } }
      const docs = registros.filter((r) => r.ref_id === a.p_id)
      for (const r of docs) registros.splice(registros.indexOf(r), 1)
      const [c] = colaboradores.splice(i, 1)
      return { data: { documentos: docs.length, anexos: docs.map((r) => r.anexo_path).filter(Boolean), foto: c.foto_path ?? null }, error: null }
    }
    if (n === 'convites_pendentes') return { data: [{ id: profiles[profiles.length - 1].id, convidado_em: new Date(hoje.getTime() - 2 * 864e5).toISOString() }], error: null }
    return { data: n === 'eh_dono_plataforma' ? false : null, error: null }
  },
  auth: {
    getSession: async () => ({ data: { session: sessao } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    getUser: async () => ({ data: { user: sessao?.user ?? null } }), signOut: async () => ({}),
  },
  storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: '#' } }), upload: async () => ({}), remove: async () => ({}) }) },
  functions: { invoke: async () => ({ data: { emails: 1 }, error: null }) },
}
