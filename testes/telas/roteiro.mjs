// Roteiro automático das telas do DocUpdate SST, nos 4 perfis, com o Supabase simulado.
// Abre cada tela, confere o título esperado, os menus de cada perfil, os bloqueios de acesso,
// as janelas principais e se algo estoura a largura no celular. Falhou algo: termina com erro.
// Uso: npm run testar:telas   (na primeira vez: npx playwright install chromium)
import { execSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { chromium } from 'playwright'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const DIST = path.join(aqui, '.dist')
execSync(`npx vite build -c ${path.join(aqui, 'vite.telas.mjs')}`, { stdio: 'inherit', cwd: path.join(aqui, '../..') })

// Servidor estático com volta para o index.html (rotas do React Router)
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf', '.json': 'application/json' }
const servidor = createServer(async (req, res) => {
  let arq = path.join(DIST, decodeURIComponent(req.url.split('?')[0]))
  try { if ((await stat(arq)).isDirectory()) arq = path.join(arq, 'index.html') } catch { arq = path.join(DIST, 'index.html') }
  try { res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); res.end(await readFile(arq)) }
  catch { res.writeHead(404); res.end() }
}).listen(0)
const BASE = `http://127.0.0.1:${servidor.address().port}`

// O que cada perfil abre: [rota, texto esperado na página] — rota bloqueada volta ao Painel
const PAINEL = 'dos documentos em dia'
const PERFIS = {
  admin: {
    menu: ['Painel', 'Cadastros', 'Matrizes e prazos', 'Usuários', 'Relatórios', 'Consulta documentos'],
    semMenu: ['Gestão de documentos'],
    abre: [['/', PAINEL], ['/cadastros/empresas', 'Empresas'], ['/cadastros/equipe', 'Equipe e terceiros'], ['/cadastros/obras', 'Obras'],
      ['/cadastros/equipamentos', 'Equipamentos'], ['/cadastros/aprovacoes', 'Aprovações'], ['/matriz/funcao', 'Matriz função'],
      ['/matriz/obra', 'Documentos de obra'], ['/matriz/prazos', 'Prazos e avisos'], ['/usuarios', 'Usuários'], ['/relatorios', 'Relatório para fiscalização'],
      ['/relatorios/historico', 'Histórico de alterações'], ['/relatorios/acessos', 'Registro de acessos'], ['/crachas', 'Crachás'], ['/crachas/leituras', 'Leituras do crachá'], ['/documentos', 'Documentos e certificados'], ['/conta', 'Minha conta']],
    bloqueia: [],
  },
  tecnico: {
    menu: ['Painel', 'Gestão de documentos', 'Matrizes e prazos', 'Relatórios'],
    semMenu: ['Usuários', 'Consulta documentos', 'Minha conta'],
    abre: [['/cadastros/equipe', 'Equipe e terceiros'], ['/cadastros/aprovacoes', 'Aprovações'], ['/matriz/funcao', 'Matriz função'], ['/relatorios/historico', 'Histórico de alterações']],
    bloqueia: ['/usuarios', '/conta', '/relatorios/acessos'],
  },
  operador: {
    menu: ['Painel', 'Gestão de documentos', 'Relatórios'],
    semMenu: ['Matrizes e prazos', 'Usuários', 'Consulta documentos'],
    abre: [['/cadastros/equipe', 'Equipe e terceiros'], ['/cadastros/equipamentos', 'Equipamentos'], ['/relatorios', 'Relatório para fiscalização']],
    bloqueia: ['/matriz/funcao', '/cadastros/aprovacoes', '/relatorios/historico', '/relatorios/acessos', '/crachas', '/usuarios', '/conta'],
  },
  terceirizada: {
    menu: ['Painel', 'Gestão de documentos', 'Relatórios', 'Consulta documentos'],
    semMenu: ['Matrizes e prazos', 'Usuários'],
    abre: [['/cadastros/equipe', 'Meus colaboradores'], ['/documentos', 'Documentos e certificados'], ['/relatorios', 'Relatório para fiscalização']],
    bloqueia: ['/cadastros/empresas', '/cadastros/aprovacoes', '/matriz/funcao', '/relatorios/historico', '/relatorios/acessos', '/crachas', '/usuarios', '/conta'],
  },
}
// Janelas e botões (perfil administrador): [rota, cliques..., texto esperado]
const JANELAS = [
  ['/', ['summary[aria-label^="Avisos"]'], 'aguardando aprovação'],
  ['/', ['summary.ajuda'], 'Baixar tutorial em PDF'],
  ['/', ['text=Personalizar painel'], 'Marque os painéis'],
  ['/cadastros/equipe', ['text=Novo colaborador'], 'Vai gerar'],
  ['/cadastros/equipe', ['text=Importar planilha'], 'Baixar modelo'],
  ['/cadastros/empresas', ['tbody tr >> nth=0 >> text=Documentos'], 'Renovar'],
  ['/cadastros/empresas', ['tbody tr >> nth=0 >> text=Documentos', 'dialog >> text=Renovar >> nth=0'], 'Data de emissão'],
  ['/cadastros/aprovacoes', ['button:has-text("Reprovar") >> nth=0'], 'Motivo'],
  ['/matriz/funcao', ['text=Cartões'], 'Exigências'],
]

const resultados = []
const registrar = (ok, perfil, teste, detalhe = '') => resultados.push({ ok, perfil, teste, detalhe })
const navegador = await chromium.launch()

async function abrir(papel, rota, largura = 1366, extra = {}) {
  const ctx = await navegador.newContext({ viewport: { width: largura, height: 900 } })
  const pg = await ctx.newPage()
  const erros = []
  pg.on('pageerror', (e) => erros.push(e.message))
  pg.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) erros.push(m.text()) })
  await pg.goto(BASE + '/')
  await pg.evaluate(([p, x]) => { localStorage.clear(); localStorage.setItem('tut-papel', p); localStorage.setItem('tema', 'claro'); localStorage.setItem('matriz-modo', 'tabela'); for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v) }, [papel, extra])
  await pg.goto(BASE + rota)
  await pg.waitForTimeout(500)
  return { pg, ctx, erros }
}
const temTexto = (pg, t) => pg.locator('main, dialog[open], .sino-painel, .ajuda-painel').getByText(t, { exact: false }).first().isVisible().catch(() => false)

for (const [papel, cfg] of Object.entries(PERFIS)) {
  // Menu
  const { pg, ctx, erros } = await abrir(papel, '/')
  const itens = [...await pg.locator('nav.lat-nav > ul > li > a').allInnerTexts(), ...await pg.locator('.usuario-painel a').allTextContents()]
  for (const m of cfg.menu) registrar(itens.some((i) => i.trim() === m), papel, `menu tem "${m}"`)
  for (const m of cfg.semMenu) registrar(!itens.some((i) => i.trim() === m), papel, `menu não tem "${m}"`)
  registrar(erros.length === 0, papel, 'Painel abre sem erro', erros.join(' | '))
  await ctx.close()
  // Telas permitidas
  for (const [rota, texto] of cfg.abre) {
    const t = await abrir(papel, rota)
    const ok = (await temTexto(t.pg, texto)) && t.erros.length === 0
    registrar(ok, papel, `abre ${rota}`, ok ? '' : `esperava "${texto}"; ${t.erros.join(' | ')}`)
    await t.ctx.close()
  }
  // Telas bloqueadas: voltam para o Painel
  for (const rota of cfg.bloqueia) {
    const t = await abrir(papel, rota)
    const ok = new URL(t.pg.url()).pathname === '/'
    registrar(ok, papel, `bloqueia ${rota}`, ok ? '' : `ficou em ${t.pg.url()}`)
    await t.ctx.close()
  }
}

// Janelas
for (const [rota, cliques, texto] of JANELAS) {
  const t = await abrir('admin', rota)
  let det = ''
  try { for (const c of cliques) { await t.pg.locator(c).first().click({ timeout: 3000 }); await t.pg.waitForTimeout(300) } } catch (e) { det = 'clique falhou: ' + e.message.split('\n')[0] }
  const ok = !det && (await temTexto(t.pg, texto)) && t.erros.length === 0
  registrar(ok, 'admin', `janela ${rota} → "${texto}"`, ok ? '' : det || t.erros.join(' | '))
  await t.ctx.close()
}

// Celular: nenhuma tela pode ficar mais larga que a tela
for (const [rota] of PERFIS.admin.abre) {
  const t = await abrir('admin', rota, 390)
  const larg = await t.pg.evaluate(() => document.documentElement.scrollWidth)
  registrar(larg <= 391, 'celular', `${rota} cabe em 390 px`, larg > 391 ? `largura ${larg}px` : '')
  await t.ctx.close()
}

// Textos legais e aceite
for (const [rota, titulo] of [['/termos', 'Termos de Uso'], ['/privacidade', 'Política de Privacidade'], ['/lgpd', 'Acordo de Tratamento de Dados']]) {
  for (const larg of [1366, 390]) {
    const t = await abrir('admin', rota, larg)
    const h1 = await t.pg.locator('.legal-texto h1').first().innerText().catch(() => '')
    const tamanho = await t.pg.evaluate(() => document.documentElement.scrollWidth)
    const ok = h1.includes(titulo) && t.erros.length === 0 && tamanho <= larg + 1
    registrar(ok, 'público', `${rota} abre (${larg}px)`, ok ? '' : `título "${h1}", largura ${tamanho}px; ${t.erros.join(' | ')}`)
    await t.ctx.close()
  }
}
{
  const t = await abrir('admin', '/', 1366, { 'tut-aceite': 'nao' })
  const janela = await t.pg.locator('.fundo-dialogo.aceite').isVisible().catch(() => false)
  const botao = t.pg.getByRole('button', { name: 'Aceitar e continuar' })
  const travado = janela && (await botao.isDisabled())
  await t.pg.locator('.aceite input[type=checkbox]').check().catch(() => {})
  await botao.click().catch(() => {})
  await t.pg.waitForTimeout(300)
  const fechou = !(await t.pg.locator('.fundo-dialogo.aceite').isVisible().catch(() => false))
  registrar(travado && fechou, 'admin', 'sem aceite: janela trava até marcar e aceitar', `janela=${janela} travado=${travado} fechou=${fechou}`)
  await t.ctx.close()
}
for (const papel of ['tecnico', 'terceirizada']) {
  const t = await abrir(papel, '/', 1366, { 'tut-aceite': 'nao' })
  const janela = await t.pg.locator('.fundo-dialogo.aceite').isVisible().catch(() => false)
  const aviso = await t.pg.locator('.aviso-privacidade').isVisible().catch(() => false)
  await t.pg.getByRole('button', { name: 'Entendi' }).click().catch(() => {})
  await t.pg.waitForTimeout(300)
  const sumiu = !(await t.pg.locator('.aviso-privacidade').isVisible().catch(() => false))
  registrar(!janela && aviso && sumiu, papel, 'não pede Termos; mostra aviso de privacidade uma vez', `janela=${janela} aviso=${aviso} sumiu=${sumiu}`)
  await t.ctx.close()
}
{
  const t = await abrir('admin', '/')
  const nada = !(await t.pg.locator('.fundo-dialogo.aceite, .aviso-privacidade').first().isVisible().catch(() => false))
  const links = await t.pg.locator('.links-legais a').count()
  registrar(nada && links === 3, 'admin', 'com aceite: nada aparece; rodapé tem os 3 links', `aviso=${!nada} links=${links}`)
  await t.ctx.close()
}

// Painel: os blocos "Documentos vencidos" e "Próximos a vencer" saíram (os quadros do topo fazem o mesmo)
for (const papel of ['admin', 'tecnico', 'operador', 'terceirizada']) {
  const t = await abrir(papel, '/')
  const kv = Number((await t.pg.locator('.kpis > *', { hasText: 'Documentos vencidos' }).first().innerText().catch(() => '')).match(/\d+/)?.[0] ?? -1)
  const blocos = await t.pg.locator('section.bloco h3', { hasText: /^(Documentos vencidos|Próximos a vencer)/ }).count()
  registrar(kv >= 0 && blocos === 0, papel, 'painel: quadro de vencidos no topo e sem os blocos repetidos', `vencidos ${kv}, blocos repetidos ${blocos}`)
  await t.ctx.close()
}

// Painel: blocos novos por perfil
for (const [papel, esperado, ausente] of [
  ['admin', ['Impedidos de trabalhar', 'Aguardando sua aprovação'], ['Envios reprovados']],
  ['tecnico', ['Impedidos de trabalhar', 'Aguardando sua aprovação'], ['Envios reprovados']],
  ['operador', ['Impedidos de trabalhar'], ['Aguardando sua aprovação', 'Envios reprovados']],
  ['terceirizada', ['O que falta para liberar sua equipe', 'Envios reprovados', 'sem a assinatura'], ['Aguardando sua aprovação', 'Impedidos de trabalhar']],
]) {
  const t = await abrir(papel, '/')
  const txt = await t.pg.locator('main').innerText()
  const faltando = esperado.filter((x) => !txt.includes(x)), sobrando = ausente.filter((x) => txt.includes(x))
  registrar(!faltando.length && !sobrando.length && t.erros.length === 0, papel, 'painel: blocos do perfil', `falta: ${faltando.join(', ')} | sobra: ${sobrando.join(', ')} ${t.erros.join(' | ')}`)
  await t.ctx.close()
}

// Menu lateral: recolher (computador) e gaveta (celular)
{
  const t = await abrir('admin', '/cadastros/equipe')
  const subLado = await t.pg.locator('nav.lat-nav .lat-sub a', { hasText: 'Empresas' }).isVisible()
  await t.pg.getByRole('button', { name: 'Recolher menu' }).click(); await t.pg.waitForTimeout(500)
  const larg = await t.pg.locator('aside.lateral').evaluate((e) => e.getBoundingClientRect().width)
  const subTopo = await t.pg.locator('header nav.subnav a', { hasText: 'Empresas' }).isVisible()
  await t.pg.reload(); await t.pg.waitForTimeout(800)
  const lembrou = await t.pg.locator('.casca.recolhido').count()
  registrar(subLado && larg < 80 && subTopo && lembrou === 1, 'admin', 'menu lateral: submenu embaixo do item, recolhe para ícones e lembra a escolha', `subLado=${subLado} larg=${larg} subTopo=${subTopo} lembrou=${lembrou}`)
  await t.ctx.close()
  const c = await abrir('admin', '/', 390)
  const escondido = !(await c.pg.locator('aside.lateral').isVisible())
  await c.pg.getByRole('button', { name: 'Abrir menu' }).click(); await c.pg.waitForTimeout(400)
  const aberto = await c.pg.locator('nav.lat-nav a', { hasText: 'Cadastros' }).isVisible()
  await c.pg.locator('nav.lat-nav a', { hasText: 'Cadastros' }).click(); await c.pg.waitForTimeout(500)
  const fechou = !(await c.pg.locator('aside.lateral').isVisible())
  registrar(escondido && aberto && fechou, 'celular', 'menu ☰ abre a gaveta e fecha ao escolher', `escondido=${escondido} aberto=${aberto} fechou=${fechou}`)
  await c.ctx.close()
}

// Painel: evolução do % em dia e celular
{
  const t = await abrir('admin', '/')
  const graf = await t.pg.locator('.evolucao-graf svg').isVisible().catch(() => false)
  const txt = await t.pg.locator('.evolucao-txt').innerText().catch(() => '')
  registrar(graf && /pontos|estável/.test(txt), 'admin', 'painel: gráfico de evolução com a variação', txt)
  await t.ctx.close()
}
{
  const t = await abrir('admin', '/', 390)
  const ordem = await t.pg.locator('.blocos > section h3').allInnerTexts()
  const primeiros = ordem.slice(0, 3).join(' | ')
  const recolhidos = await t.pg.locator('.bloco.recolhido').count()
  await t.pg.locator('.bloco.recolhido .bloco-abrir').first().click()
  const abriu = (await t.pg.locator('.bloco.recolhido').count()) === recolhidos - 1
  const largura = await t.pg.evaluate(() => document.documentElement.scrollWidth)
  registrar(recolhidos >= 4 && abriu && largura <= 391, 'admin', 'celular: principais primeiro, demais recolhidos e abrem ao tocar', `primeiros: ${primeiros}; recolhidos=${recolhidos} abriu=${abriu} largura=${largura}`)
  await t.ctx.close()
}

// "Impede o trabalho": exigência desmarcada não deixa o colaborador impedido
{
  const t = await abrir('admin', '/')
  const motivos = await t.pg.locator('section.bloco', { hasText: 'Impedidos de trabalhar' }).innerText()
  registrar(!motivos.includes('Ficha de EPI'), 'admin', 'painel: exigência que não impede fica fora dos impedidos', '')
  await t.ctx.close()
  const m = await abrir('admin', '/matriz/prazos')
  const col = await m.pg.getByRole('columnheader', { name: 'Impede o trabalho' }).count()
  const marcas = await m.pg.locator('label.impede input').count()
  registrar(col === 1 && marcas > 0, 'admin', 'Prazos e avisos: coluna "Impede o trabalho" nas exigências de colaborador', `colunas=${col} marcas=${marcas}`)
  await m.ctx.close()
}

// Crachá com QR code
{
  const cod = 'cracha' + '0'.repeat(27) // Carlos Mendes no simulado
  const t = await abrir('admin', `/cracha/${cod}`, 390)
  const res = await t.pg.locator('.cracha-res').innerText().catch(() => '')
  const det = await t.pg.locator('.cracha-detalhe li').count()
  const larg = await t.pg.evaluate(() => document.documentElement.scrollWidth)
  registrar(/LIBERADO|IMPEDIDO/.test(res) && det > 0 && larg <= 391 && t.erros.length === 0, 'público', 'crachá: logado vê situação e detalhe (390px)', `${res.split('\n')[0]} det=${det} larg=${larg} ${t.erros.join(' | ')}`)
  await t.ctx.close()
  const p = await abrir('admin', `/cracha/${cod}`, 390, { 'tut-sessao': 'nao' })
  const res2 = await p.pg.locator('.cracha-res').innerText().catch(() => '')
  const det2 = await p.pg.locator('.cracha-detalhe').count()
  registrar(/LIBERADO|IMPEDIDO/.test(res2) && det2 === 0, 'público', 'crachá: sem login mostra só a situação', `${res2.split('\n')[0]} detalhe=${det2}`)
  await p.ctx.close()
  const q = await abrir('admin', '/cracha/codigo-inexistente-0000000000', 390, { 'tut-sessao': 'nao' })
  const res3 = await q.pg.locator('.cracha-res').innerText().catch(() => '')
  registrar(res3.includes('inválido'), 'público', 'crachá: código inexistente avisa que é inválido', res3.split('\n')[0])
  await q.ctx.close()
}
{
  const t = await abrir('admin', '/crachas')
  const botao = await t.pg.locator('nav.lat-nav a.nav-cracha').isVisible().catch(() => false)
  const naEquipe = await (async () => { const e = await abrir('admin', '/cadastros/equipe'); const n = await e.pg.getByRole('button', { name: /Imprimir crachás/ }).count(); await e.ctx.close(); return n })()
  registrar(botao && naEquipe === 0, 'admin', 'Crachás: botão amarelo no menu e fora da Equipe', `botao=${botao} naEquipe=${naEquipe}`)
  await t.pg.getByRole('button', { name: /Imprimir crachás/ }).click()
  await t.pg.getByRole('button', { name: /Gerar PDF/ }).click()
  await t.pg.waitForTimeout(800)
  const cartoes = await t.pg.locator('.crachas-impressao .cracha-cartao').count()
  const qr = await t.pg.locator('.crachas-impressao .cc-qr svg').count()
  registrar(cartoes > 0 && qr === cartoes && t.erros.length === 0, 'admin', 'Crachás: imprimir gera um cartão com QR por colaborador', `cartoes=${cartoes} qr=${qr} ${t.erros.join(' | ')}`)
  await t.ctx.close()
}

// Foto do colaborador
{
  const t = await abrir('admin', '/cadastros/equipe')
  await t.pg.getByRole('button', { name: /Editar/ }).first().click()
  const foto = await t.pg.locator('.foto-colab').isVisible().catch(() => false)
  const input = await t.pg.locator('.foto-colab input[type=file][capture=user]').count()
  registrar(foto && input === 1, 'admin', 'Editar colaborador: "Adicionar foto" abre a câmera frontal no celular', `foto=${foto} input=${input}`)
  await t.ctx.close()
}

// Modelo de planilha: botão em Equipe, linhas de exemplo ignoradas
{
  const t = await abrir('admin', '/cadastros/equipe')
  const [down] = await Promise.all([t.pg.waitForEvent('download', { timeout: 5000 }).catch(() => null), t.pg.getByRole('button', { name: 'Modelo de planilha' }).click()])
  registrar(down?.suggestedFilename() === 'modelo-importacao-colaboradores.xlsx', 'admin', 'Equipe: botão "Modelo de planilha" baixa o modelo', down?.suggestedFilename() ?? 'sem download')
  await t.pg.getByRole('button', { name: 'Importar planilha' }).click()
  await t.pg.locator('dialog input[type=file]').setInputFiles(new URL('../../public/modelo-importacao-colaboradores.xlsx', import.meta.url).pathname)
  await t.pg.waitForTimeout(800)
  const aviso = await t.pg.locator('dialog .erro').innerText().catch(() => '')
  registrar(aviso.includes('só tem as linhas de exemplo'), 'admin', 'Importar o modelo sem preencher avisa que só há exemplos', aviso)
  await t.pg.locator('dialog input[type=file]').setInputFiles(new URL('./planilha-com-1.xlsx', import.meta.url).pathname)
  await t.pg.waitForTimeout(800)
  const linhas = await t.pg.locator('dialog tbody tr').allInnerTexts()
  registrar(linhas.length === 1 && linhas[0].startsWith('5') && linhas[0].includes('Pedro Teste'), 'admin', 'Importar: exemplos ignorados e a linha real aparece com o número certo', linhas.join(' | '))
  await t.ctx.close()
}

// Matriz de função: editar o nome da função (cartões e tabela)
for (const modo of ['cartoes', 'tabela']) {
  const t = await abrir('admin', '/matriz/funcao', 1366, { 'matriz-modo': modo })
  const botoes = await t.pg.getByRole('button', { name: /^Editar a função/ }).count()
  await t.pg.getByRole('button', { name: /^Editar a função/ }).first().click()
  await t.pg.waitForTimeout(300)
  const campo = t.pg.locator('dialog[open] input[type=text]')
  const atual = await campo.inputValue().catch(() => '')
  const outra = await t.pg.locator(modo === 'cartoes' ? '.cartao-funcao-topo b' : '.nome-acao b').nth(1).innerText()
  await campo.fill(outra)
  const avisa = await t.pg.locator('dialog .erro').innerText().catch(() => '')
  registrar(botoes > 0 && atual.length > 0 && avisa.includes('Já existe'), 'admin', `Matriz (${modo}): Editar função abre com o nome e avisa nome repetido`, `botoes=${botoes} atual=${atual} aviso=${avisa}`)
  await t.ctx.close()
}

// Importação: corrigir função e empresa na prévia e criar função com as exigências
{
  const t = await abrir('admin', '/cadastros/equipe')
  await t.pg.getByRole('button', { name: 'Importar planilha' }).click()
  await t.pg.locator('dialog input[type=file]').setInputFiles(new URL('./planilha-funcoes-novas.xlsx', import.meta.url).pathname)
  await t.pg.waitForTimeout(800)
  const dlg = t.pg.locator('dialog[open]').first()
  const faltaF = await dlg.locator('fieldset.corrigir', { hasText: 'Funções' }).locator('.corrigir-linha').count()
  const faltaE = await dlg.locator('fieldset.corrigir', { hasText: 'Empresas' }).locator('.corrigir-linha').count()
  const antes = await dlg.locator('tbody tr.linha-erro').count()
  await dlg.locator('.corrigir-linha', { hasText: 'Pedreiro Oficial' }).locator('select').selectOption({ label: 'Pedreiro' })
  await dlg.locator('.corrigir-linha', { hasText: 'Alfa Eletrica' }).locator('select').selectOption({ label: 'Alfa Elétrica Ltda' })
  await dlg.locator('.corrigir-linha', { hasText: 'Soldador' }).locator('select').selectOption({ label: '+ Criar a função "Soldador"' })
  await t.pg.waitForTimeout(600)
  const janela = t.pg.locator('dialog[open]', { hasText: 'Exigências da função "Soldador"' })
  const abriu = await janela.isVisible().catch(() => false)
  await janela.locator('input[type=checkbox]').first().check().catch(() => {})
  await janela.getByRole('button', { name: /Salvar/ }).click().catch(() => {})
  await t.pg.waitForTimeout(500)
  const depois = await t.pg.locator('dialog[open] tbody tr.linha-erro').count()
  const errosTxt = await t.pg.locator('dialog[open] tbody tr.linha-erro').allInnerTexts()
  const botao = await t.pg.locator('dialog[open]').getByRole('button', { name: /^Importar \d/ }).innerText().catch(() => '')
  registrar(faltaF === 2 && faltaE === 1 && antes === 3 && abriu && depois === 0 && botao === 'Importar 3', 'admin',
    'Importar: corrige função/empresa na prévia e cria função com janela de exigências', `faltaF=${faltaF} faltaE=${faltaE} erros ${antes}→${depois} janela=${abriu} botão="${botao}" ${errosTxt.join(' | ')}`)
  await t.ctx.close()
}
{
  const t = await abrir('terceirizada', '/cadastros/equipe')
  await t.pg.getByRole('button', { name: 'Importar planilha' }).click()
  await t.pg.locator('dialog input[type=file]').setInputFiles(new URL('./planilha-funcoes-novas.xlsx', import.meta.url).pathname)
  await t.pg.waitForTimeout(800)
  const opcoes = await t.pg.locator('dialog[open] .corrigir-linha select').first().locator('option').allInnerTexts()
  const empresas = await t.pg.locator('dialog[open] fieldset.corrigir', { hasText: 'Empresas' }).count()
  registrar(!opcoes.some((o) => o.includes('Criar')) && empresas === 0, 'terceirizada', 'Importar: contratada só escolhe função existente (não cria) e não escolhe empresa', opcoes.join(' | '))
  await t.ctx.close()
}

// Importar de verdade: depois de gravar, a lista da Equipe já mostra os novos
{
  const t = await abrir('admin', '/cadastros/equipe')
  const antes = await t.pg.locator('main tbody tr').count()
  await t.pg.getByRole('button', { name: 'Importar planilha' }).click()
  await t.pg.locator('dialog input[type=file]').setInputFiles(new URL('./planilha-importar.xlsx', import.meta.url).pathname)
  await t.pg.waitForTimeout(800)
  await t.pg.locator('dialog[open]').getByRole('button', { name: /^Importar \d/ }).click()
  await t.pg.waitForTimeout(1000)
  const msg = await t.pg.locator('dialog[open]').innerText().catch(() => '')
  await t.pg.locator('dialog[open]').getByRole('button', { name: 'Fechar' }).click().catch(() => {})
  await t.pg.waitForTimeout(400)
  const depois = await t.pg.locator('main tbody tr').count()
  const temPedro = (await t.pg.locator('main tbody').innerText()).includes('Pedro Teste')
  registrar(/1 colaborador importado/.test(msg) && depois === antes + 1 && temPedro && t.erros.length === 0, 'admin', 'Importar: depois de gravar, a lista já mostra o novo colaborador',
    `antes=${antes} depois=${depois} pedro=${temPedro} ${t.erros.join(' | ')}`)
  await t.ctx.close()
}

// Usuários: convite pendente e reenviar
{
  const t = await abrir('admin', '/usuarios')
  const pill = await t.pg.locator('main .pill', { hasText: 'Convite pendente' }).count()
  const botao = await t.pg.getByRole('button', { name: 'Reenviar convite' }).count()
  registrar(pill === 1 && botao === 1 && t.erros.length === 0, 'admin', 'Usuários: convite pendente com botão Reenviar convite', `pill=${pill} botao=${botao}`)
  await t.ctx.close()
}

// Relatório: cabeçalho da contratada com os dados dela e a construtora como contratante
{
  const t = await abrir('terceirizada', '/relatorios')
  const cab = await t.pg.locator('.rel-ident').innerText().catch(() => '')
  const logo = await t.pg.locator('.rel-cab img.rel-logo').count()
  const a = await abrir('admin', '/relatorios')
  const cabA = await a.pg.locator('.rel-ident').innerText().catch(() => '')
  registrar(cab.includes('Alfa Elétrica') && cab.includes('Contratante: Construtora Exemplo') && logo === 0 && !cabA.includes('Contratante'), 'terceirizada',
    'Relatório da contratada: cabeçalho com os dados dela e "Contratante"', cab.split('\n').slice(1, 3).join(' | '))
  await t.ctx.close(); await a.ctx.close()
}

// Cadastro completo de contratada
{
  const t = await abrir('admin', '/cadastros/empresas')
  const incompleto = await t.pg.locator('main .pill', { hasText: 'Cadastro incompleto' }).count()
  await t.pg.getByRole('button', { name: 'Nova contratada' }).click()
  const dlg = t.pg.locator('dialog[open]')
  await dlg.locator('label:has-text("Nome da empresa") input').fill('Gama Pinturas Ltda')
  await dlg.getByRole('button', { name: 'Salvar' }).click()
  const erroFalta = (await t.pg.locator('dialog[open]').isVisible()) ? 'Preencha (bloqueado)' : ''
  await dlg.locator('label:has-text("CNPJ") input').fill('11222333000181')
  await dlg.locator('label:has-text("Telefone") input').fill('41999990000')
  await dlg.locator('label:has-text("E-mail") input').fill('contato@gama.com.br')
  await dlg.locator('label:has-text("Responsável") input').fill('Rita Gama')
  await dlg.locator('label:has-text("CEP") input').fill('80000000')
  await dlg.locator('label:has-text("Rua") input').fill('Rua XV')
  await dlg.locator('label:has-text("Número") input').fill('100')
  await dlg.locator('label:has-text("Bairro") input').fill('Centro')
  await dlg.locator('label:has-text("Cidade") input').fill('Curitiba')
  await dlg.locator('label:has-text("UF") select').selectOption('PR')
  await dlg.getByRole('button', { name: 'Salvar' }).click()
  await t.pg.waitForTimeout(600)
  const fechou = !(await t.pg.locator('dialog[open]').isVisible().catch(() => false))
  const editar = await t.pg.locator('main').getByRole('button', { name: 'Editar' }).count()
  registrar(incompleto > 0 && erroFalta.includes('Preencha') && fechou && editar > 0 && t.erros.length === 0, 'admin',
    'Empresas: Nova contratada exige os dados; antigas aparecem como incompletas; botão Editar', `incompleto=${incompleto} erro="${erroFalta}" fechou=${fechou} editar=${editar}`)
  await t.ctx.close()
}

// Contratada: aba Minha empresa e janela obrigatória quando o cadastro está incompleto
{
  const t = await abrir('terceirizada', '/cadastros/minha-empresa')
  const menu = await t.pg.locator('nav a', { hasText: 'Minha empresa' }).count()
  const txt = await t.pg.locator('main').innerText()
  const janela0 = await t.pg.locator('.fundo-dialogo.aceite').count()
  registrar(menu === 1 && txt.includes('Documentos da empresa') && txt.includes('Dados da empresa') && janela0 === 0 && t.erros.length === 0, 'terceirizada',
    'Minha empresa: documentos e dados; cadastro completo não pede nada', `menu=${menu} janela=${janela0}`)
  await t.ctx.close()
  const i = await abrir('terceirizada', '/', 1366, { 'tut-empresa-incompleta': 'sim' })
  const janela = await i.pg.locator('.fundo-dialogo.aceite', { hasText: 'Complete os dados da sua empresa' }).isVisible().catch(() => false)
  const aviso = await i.pg.locator('.fundo-dialogo.aceite .crit').innerText().catch(() => '')
  const travado = await i.pg.locator('.fundo-dialogo.aceite input[readonly]').count()
  await i.pg.getByRole('button', { name: 'Completar depois' }).click().catch(() => {})
  await i.pg.waitForTimeout(300)
  const fechou = !(await i.pg.locator('.fundo-dialogo.aceite').isVisible().catch(() => false))
  const logado = await i.pg.locator('main').isVisible().catch(() => false)
  registrar(janela && /Acesso \d de 3/.test(aviso) && travado === 2 && fechou && logado, 'terceirizada', 'Cadastro incompleto: "Completar depois" fecha sem deslogar, com a contagem de acessos', `janela=${janela} aviso="${aviso}" fechou=${fechou}`)
  await i.ctx.close()
  const o = await abrir('terceirizada', '/', 1366, { 'tut-empresa-incompleta': 'sim', 'tut-acessos-extra': '5' })
  const adiar = await o.pg.getByRole('button', { name: 'Completar depois' }).count()
  const sairB = await o.pg.locator('.fundo-dialogo.aceite').getByRole('button', { name: 'Sair' }).count()
  const avisoO = await o.pg.locator('.fundo-dialogo.aceite .erro').innerText().catch(() => '')
  registrar(adiar === 0 && sairB === 1 && avisoO.includes('prazo'), 'terceirizada', 'Cadastro incompleto depois de 3 acessos: obrigatório (só Sair)', `adiar=${adiar} sair=${sairB} aviso="${avisoO}"`)
  await o.ctx.close()
  const a = await abrir('admin', '/cadastros/minha-empresa')
  registrar(new URL(a.pg.url()).pathname === '/', 'admin', 'Minha empresa é só da contratada', a.pg.url())
  await a.ctx.close()
}

// Contratada sem CNPJ: pode informar o CNPJ (só o nome fica travado) e consegue salvar
{
  const t = await abrir('terceirizada', '/', 1366, { 'tut-empresa-incompleta': 'sem-cnpj' })
  const d = t.pg.locator('.fundo-dialogo.aceite')
  const travados = await d.locator('input[readonly]').count()
  await d.locator('label:has-text("CNPJ") input').fill('45723174000110')
  await d.locator('label:has-text("Telefone") input').fill('41999990000')
  await d.locator('label:has-text("Responsável") input').fill('Marcos Alfa')
  await d.getByRole('button', { name: 'Salvar e continuar' }).click()
  await t.pg.waitForTimeout(500)
  const fechou = !(await d.isVisible().catch(() => false))
  const msg = fechou ? '' : await d.locator('.erro').last().innerText().catch(() => '')
  registrar(travados === 1 && fechou, 'terceirizada', 'Contratada sem CNPJ: informa o CNPJ e consegue salvar', `travados=${travados} fechou=${fechou} ${msg}`)
  await t.ctx.close()
}

await navegador.close()
servidor.close()
for (const r of resultados) console.log(`${r.ok ? 'OK    ' : 'FALHOU'}  ${r.perfil.padEnd(12)} ${r.teste}${r.detalhe ? '  (' + r.detalhe + ')' : ''}`)
const falhas = resultados.filter((r) => !r.ok).length
console.log(`\n${resultados.length - falhas} de ${resultados.length} verificações passaram`)
process.exit(falhas ? 1 : 0)
