import { Fragment, useEffect } from 'react'
import { Link } from 'react-router-dom'
import termos from '../legal/termos.md?raw'
import privacidade from '../legal/privacidade.md?raw'
import lgpd from '../legal/lgpd.md?raw'
import { EMPRESA, VERSAO, VIGENCIA, completo } from '../legal/empresa'

const TEXTOS = { termos, privacidade, lgpd }
const TITULOS = { termos: 'Termos de Uso', privacidade: 'Política de Privacidade', lgpd: 'Acordo de Tratamento de Dados' }

const falta = '[a preencher]'
const VALORES = {
  VERSAO, VIGENCIA,
  RAZAO: EMPRESA.razaoSocial || '[razão social a preencher]',
  CNPJ: EMPRESA.cnpj || falta,
  ENDERECO: EMPRESA.endereco || falta,
  FORO: EMPRESA.foro || falta,
  EMAIL: EMPRESA.emailPrivacidade,
  SITE: EMPRESA.site,
  APP: EMPRESA.app,
  DIAS: String(EMPRESA.diasRetencao),
  REGIAO: EMPRESA.regiaoDados || 'a confirmar',
}

// Negrito e links dentro de uma linha.
function Linha({ t }) {
  const partes = t.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g)
  return partes.map((p, i) => {
    if (p.startsWith('**')) return <b key={i}>{p.slice(2, -2)}</b>
    const m = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (m) return m[2].startsWith('/') ? <Link key={i} to={m[2]}>{m[1]}</Link> : <a key={i} href={m[2]} target="_blank" rel="noopener">{m[1]}</a>
    return <Fragment key={i}>{p}</Fragment>
  })
}

// Markdown simples: títulos, parágrafos, listas e tabelas.
export function Markdown({ texto }) {
  const preenchido = texto.replace(/\{\{(\w+)\}\}/g, (_, k) => VALORES[k] ?? '')
  const blocos = preenchido.trim().split(/\n\s*\n/)
  return blocos.map((b, i) => {
    const linhas = b.split('\n')
    if (b.startsWith('### ')) return <h3 key={i}><Linha t={b.slice(4)} /></h3>
    if (b.startsWith('## ')) return <h2 key={i}><Linha t={b.slice(3)} /></h2>
    if (b.startsWith('# ')) return <h1 key={i}><Linha t={b.slice(2)} /></h1>
    if (linhas.every((l) => l.startsWith('- '))) return <ul key={i}>{linhas.map((l, j) => <li key={j}><Linha t={l.slice(2)} /></li>)}</ul>
    if (linhas.every((l) => l.startsWith('|'))) {
      const celulas = (l) => l.split('|').slice(1, -1).map((c) => c.trim())
      const [cab, , ...corpo] = linhas
      return (
        <div key={i} className="legal-tabela"><table>
          <thead><tr>{celulas(cab).map((c, j) => <th key={j}><Linha t={c} /></th>)}</tr></thead>
          <tbody>{corpo.map((l, j) => <tr key={j}>{celulas(l).map((c, k) => <td key={k}><Linha t={c} /></td>)}</tr>)}</tbody>
        </table></div>
      )
    }
    return <p key={i}><Linha t={b.replace(/\n/g, ' ')} /></p>
  })
}

export default function Legal({ doc }) {
  useEffect(() => { document.title = `${TITULOS[doc]} · DocUpdate` }, [doc])
  return (
    <div className="legal">
      <div className="legal-topo">
        <Link to="/" className="marca">Doc<span>Update</span></Link>
        <nav aria-label="Documentos legais">
          <Link to="/termos" aria-current={doc === 'termos' ? 'page' : undefined}>Termos de Uso</Link>
          <Link to="/privacidade" aria-current={doc === 'privacidade' ? 'page' : undefined}>Privacidade</Link>
          <Link to="/lgpd" aria-current={doc === 'lgpd' ? 'page' : undefined}>Acordo LGPD</Link>
        </nav>
      </div>
      <article className="legal-texto">
        {!completo && <p className="legal-aviso" role="note">Versão preliminar, em revisão. Alguns dados da empresa ainda serão preenchidos.</p>}
        <Markdown texto={TEXTOS[doc]} />
      </article>
      <LinksLegais />
    </div>
  )
}

export function LinksLegais() {
  // <a> comum (e não <Link>) porque também aparece fora do roteador.
  const b = import.meta.env.BASE_URL
  return (
    <p className="links-legais">
      <a href={`${b}termos`}>Termos de Uso</a> · <a href={`${b}privacidade`}>Privacidade</a> · <a href={`${b}lgpd`}>Acordo LGPD</a>
    </p>
  )
}
