import { useState } from 'react'
import { supabase } from './supabase'
import { Dialogo } from './componentes'
import { baixarCSV, cpfValido, digitos, mascara, traduzErro } from './lib'

// Importação e exportação da lista de colaboradores (Excel .xlsx ou CSV).
// As bibliotecas de Excel só são baixadas quando o usuário usa estes botões.

const LIMITE = 1000
const COLUNAS = ['Nome', 'CPF', 'Função', 'Empresa']
// Modelo de planilha (o mesmo arquivo do tutorial): abas Colaboradores e Instruções
export const MODELO = `${import.meta.env.BASE_URL}modelo-importacao-colaboradores.xlsx`
// Linhas de exemplo do modelo começam com "(exemplo)" e são ignoradas na importação
const ehExemplo = (nome) => norm(nome).startsWith('(exemplo)')

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const CABECALHO = { nome: 'nome', 'nome completo': 'nome', colaborador: 'nome', funcionario: 'nome', cpf: 'cpf',
  funcao: 'funcao', cargo: 'funcao', empresa: 'empresa', obra: 'obra' }

function lerCSV(texto) {
  const t = texto.replace(/^﻿/, '')
  const sep = (t.split('\n')[0].match(/;/g) || []).length >= (t.split('\n')[0].match(/,/g) || []).length ? ';' : ','
  const linhas = []; let linha = []; let cel = ''; let aspas = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { cel += '"'; i++ } else if (c === '"') aspas = false; else cel += c
    } else if (c === '"') aspas = true
    else if (c === sep) { linha.push(cel); cel = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      linha.push(cel); linhas.push(linha); linha = []; cel = ''
    } else cel += c
  }
  if (cel || linha.length) { linha.push(cel); linhas.push(linha) }
  return linhas
}

async function lerArquivo(arquivo) {
  if (/\.xlsx$/i.test(arquivo.name)) {
    const { readSheet } = await import('read-excel-file/browser')
    return readSheet(arquivo)
  }
  if (/\.(csv|txt)$/i.test(arquivo.name)) return lerCSV(await arquivo.text())
  throw new Error('Use um arquivo .xlsx (Excel) ou .csv. Arquivos .xls antigos: abra no Excel e salve como .xlsx.')
}

export function baixarModelo() {
  const a = document.createElement('a')
  a.href = MODELO
  a.download = 'modelo-importacao-colaboradores.xlsx'
  document.body.appendChild(a); a.click(); a.remove()
}

// Exporta a lista que está na tela (as 4 primeiras colunas servem para importar de novo)
export async function exportarColaboradores(lista, { funcoes, empresas, obras, obrigacoes }, formato = 'xlsx') {
  const nome = (l, id) => l.find((x) => x.id === id)?.nome ?? ''
  const cab = [...COLUNAS, 'Obra', 'Situação', 'Documentos vencidos', 'Sem registro', 'Vencem em até 30 dias']
  const linhas = lista.map((c) => {
    const x = obrigacoes.filter((i) => i.alvo === 'colaborador' && i.ref_id === c.id)
    const n = (k) => x.filter((i) => i.situacao === k).length
    return [c.nome, c.cpf ?? '', nome(funcoes, c.funcao_id), nome(empresas, c.empresa_id), nome(obras, c.obra_id),
      c.ativo ? 'Ativo' : 'Desligado', n('venc'), n('pend'), n('crit')]
  })
  const arquivo = `colaboradores-${new Date().toISOString().slice(0, 10)}`
  if (formato === 'csv') return baixarCSV(`${arquivo}.csv`, [cab, ...linhas])
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  await writeExcelFile([cab.map((value) => ({ value, fontWeight: 'bold' })), ...linhas],
    { columns: [{ width: 34 }, { width: 16 }, { width: 24 }, { width: 28 }, { width: 28 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 11 }],
      sheet: 'Colaboradores', stickyRowsCount: 1 }).toFile(`${arquivo}.xlsx`)
}

export default function ImportarColaboradores({ aberto, onFechar, onImportado, contratada, empresaDaContratada, colabs, funcoes, empresas, obras }) {
  const [linhas, setLinhas] = useState(null)
  const [erro, setErro] = useState('')
  const [lendo, setLendo] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [resultado, setResultado] = useState(null)

  function fechar() { setLinhas(null); setErro(''); setResultado(null); onFechar() }

  async function escolher(e) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo) return
    setErro(''); setLinhas(null); setResultado(null); setLendo(true)
    try {
      const bruto = (await lerArquivo(arquivo)).filter((l) => l.some((c) => String(c ?? '').trim()))
      if (!bruto.length) throw new Error('A planilha está vazia.')
      // Cabeçalho: reconhece pelos nomes (a coluna Obra é opcional); sem cabeçalho, usa a ordem Nome, CPF, Função, Empresa
      const cab = bruto[0].map((c) => CABECALHO[norm(c)])
      let pos = { nome: 0, cpf: 1, funcao: 2, empresa: 3 }
      let dados = bruto
      if (cab.includes('nome')) {
        pos = {}; cab.forEach((k, i) => { if (k && pos[k] === undefined) pos[k] = i })
        dados = bruto.slice(1)
      }
      if (pos.funcao === undefined) throw new Error('Não encontrei a coluna "Função". Use o modelo.')
      if (dados.every((l) => ehExemplo(l[pos.nome]))) throw new Error('A planilha só tem as linhas de exemplo. Preencha os seus colaboradores e tente de novo.')
      if (dados.length > LIMITE) throw new Error(`A planilha tem ${dados.length} linhas; o limite é ${LIMITE} por importação. Divida em partes.`)
      setLinhas(validar(dados, pos, dados === bruto ? 1 : 2))
    } catch (x) {
      setErro(x?.message || 'Não foi possível ler o arquivo.')
    }
    setLendo(false)
  }

  function validar(dados, pos, inicio) {
    const porNome = (lista) => new Map(lista.map((x) => [norm(x.nome), x]))
    const mf = porNome(funcoes), me = porNome(empresas), mo = porNome(obras)
    const cpfsExistentes = new Set(colabs.map((c) => digitos(c.cpf)).filter(Boolean))
    const nomesExistentes = new Set(colabs.map((c) => norm(c.nome)))
    const propria = empresas.find((e) => e.propria)
    const vistos = new Set()
    return dados.map((l, n) => {
      if (ehExemplo(l[pos.nome])) return null // linha de exemplo do modelo
      const v = (k) => (pos[k] === undefined ? '' : String(l[pos[k]] ?? '').trim())
      const r = { linha: n + inicio, nome: v('nome'), cpf: v('cpf'), funcao: v('funcao'), empresa: v('empresa'), obra: v('obra'), erros: [], avisos: [] }
      const d = digitos(r.cpf)
      if (!r.nome) r.erros.push('sem nome')
      const f = mf.get(norm(r.funcao))
      if (!r.funcao) r.erros.push('sem função')
      else if (!f) r.erros.push(`função "${r.funcao}" não existe`)
      if (d) {
        if (!cpfValido(d)) r.erros.push('CPF inválido')
        else if (cpfsExistentes.has(d)) r.erros.push('CPF já cadastrado')
        else if (vistos.has(d)) r.erros.push('CPF repetido na planilha')
        vistos.add(d)
      } else if (nomesExistentes.has(norm(r.nome))) r.avisos.push('já existe alguém com este nome')
      let empresa = null
      if (contratada) {
        empresa = empresaDaContratada
        if (r.empresa) r.avisos.push('empresa ignorada (vai para a sua empresa)')
      } else if (r.empresa) {
        empresa = me.get(norm(r.empresa))?.id ?? null
        if (!empresa) { r.avisos.push(`empresa "${r.empresa}" não encontrada: fica na empresa própria`); empresa = propria?.id ?? null }
      } else empresa = propria?.id ?? null
      let obra = null
      if (r.obra) {
        obra = mo.get(norm(r.obra))?.id ?? null
        if (!obra) r.avisos.push(`obra "${r.obra}" não encontrada: fica sem obra`)
      }
      r.dados = { nome: r.nome, cpf: d && cpfValido(d) ? mascara.cpf(d) : null, funcao_id: f?.id, empresa_id: empresa, obra_id: obra }
      return r
    }).filter(Boolean)
  }

  const validas = (linhas ?? []).filter((r) => !r.erros.length)
  const temObra = (linhas ?? []).some((r) => r.obra)
  const comErro = (linhas ?? []).length - validas.length

  async function importar() {
    setGravando(true); setErro('')
    let ok = 0
    for (let i = 0; i < validas.length; i += 200) {
      const { error } = await supabase.from('colaboradores').insert(validas.slice(i, i + 200).map((r) => r.dados))
      if (error) { setErro(`Parou depois de ${ok} colaboradores: ${traduzErro(error)}`); break }
      ok += Math.min(200, validas.length - i)
    }
    setGravando(false)
    setResultado(ok)
    setLinhas(null)
    if (ok) onImportado()
  }

  return (
    <Dialogo aberto={aberto} onFechar={fechar} titulo="Importar colaboradores">
      {resultado !== null ? (
        <>
          <p><b>{resultado}</b> {resultado === 1 ? 'colaborador importado' : 'colaboradores importados'}. As exigências da matriz já foram geradas para cada um.</p>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acts"><button className="pri" onClick={fechar}>Fechar</button></div>
        </>
      ) : !linhas ? (
        <>
          <p className="mut">Planilha Excel (.xlsx) ou CSV com as colunas <b>Nome · CPF · Função · Empresa</b>. Só Nome e Função são obrigatórios; a função precisa estar escrita igual à da matriz. Até {LIMITE} linhas. As linhas de exemplo do modelo são ignoradas.</p>
          {contratada && <p className="mut">Todos entram na sua empresa.</p>}
          <p><button type="button" className="sm" onClick={baixarModelo}>Baixar modelo</button></p>
          <label className="arquivo">
            <span>{lendo ? 'Lendo…' : 'Escolher planilha'}</span>
            <input type="file" accept=".xlsx,.csv,text/csv" onChange={escolher} disabled={lendo} />
          </label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acts"><button type="button" onClick={fechar}>Cancelar</button></div>
        </>
      ) : (
        <>
          <p><b>{validas.length}</b> {validas.length === 1 ? 'linha pronta' : 'linhas prontas'} para importar{comErro > 0 && <>; <b className="venc">{comErro}</b> com erro (não serão importadas)</>}. Confira antes de confirmar.</p>
          <div className="previa">
            <table>
              <thead><tr><th>Linha</th><th>Nome</th><th>CPF</th><th>Função</th><th>Empresa</th>{temObra && <th>Obra</th>}<th>Situação</th></tr></thead>
              <tbody>
                {linhas.map((r) => (
                  <tr key={r.linha} className={r.erros.length ? 'linha-erro' : ''}>
                    <td>{r.linha}</td><td>{r.nome || '—'}</td><td>{r.cpf || '—'}</td><td>{r.funcao || '—'}</td><td>{r.empresa || '—'}</td>{temObra && <td>{r.obra || '—'}</td>}
                    <td>
                      {r.erros.length ? <span className="venc">✖ {r.erros.join('; ')}</span>
                        : r.avisos.length ? <span className="crit">⚠ {r.avisos.join('; ')}</span>
                          : <span className="ok">✔ ok</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acts">
            <button type="button" onClick={() => setLinhas(null)}>Escolher outra</button>
            <button className="pri" onClick={importar} disabled={gravando || !validas.length}>
              {gravando ? 'Importando…' : `Importar ${validas.length}`}
            </button>
          </div>
        </>
      )}
    </Dialogo>
  )
}
