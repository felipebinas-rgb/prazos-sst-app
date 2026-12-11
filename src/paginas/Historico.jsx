import { useEffect, useMemo, useState } from 'react'
import { IconFileSpreadsheet } from '@tabler/icons-react'
import { supabase } from '../supabase'
import { buscarTudo } from '../dados'
import { baixarCSV, dataBR, hojeISO, traduzErro } from '../lib'

// Histórico de alterações (trilha de auditoria): gravado por gatilho no banco.
// Só administrador e técnico leem (RLS da tabela auditoria).

const CADASTRO = {
  registros: 'Documento registrado', colaboradores: 'Colaborador', empresas: 'Empresa', obras: 'Obra',
  equipamentos: 'Equipamento', tipos_documento: 'Exigência / prazos', funcoes: 'Função', matriz: 'Matriz de função',
  obra_tipos: 'Documentos da obra', equipamento_tipos: 'Documentos do equipamento', empresa_obras: 'Empresa na obra',
  nao_aplica: 'Não se aplica', profiles: 'Usuário', contas: 'Minha conta',
}
const CAMPO = {
  nome: 'Nome', cpf: 'CPF', cnpj: 'CNPJ', funcao_id: 'Função', empresa_id: 'Empresa', obra_id: 'Obra',
  emissao: 'Emissão', vencimento: 'Vencimento', responsavel: 'Responsável', observacao: 'Observação', anexo: 'Anexo',
  ativo: 'Ativo', ativa: 'Ativa', papel: 'Perfil', email: 'E-mail', meses: 'Periodicidade (meses)', ordem: 'Ordem',
  impede: 'Impede o trabalho', aviso1: '1º aviso (dias)', aviso2: '2º aviso (dias)', aviso3: '3º aviso (dias)', base_legal: 'Base legal',
  motivo: 'Motivo', propria: 'Empresa própria', alvo: 'Vínculo', endereco: 'Endereço', razao_social: 'Razão social',
  nome_fantasia: 'Nome fantasia', logo_path: 'Logo', telefone: 'Telefone', status: 'Aprovação', motivo_reprovacao: 'Motivo da reprovação',
}
// Campos que já aparecem no nome do item
const OCULTAR = {
  registros: ['alvo', 'tipo_id', 'ref_id', 'empresa_id', 'analisado_por', 'analisado_em'], nao_aplica: ['tipo_id', 'ref_id'],
  matriz: ['funcao_id', 'tipo_id'], obra_tipos: ['obra_id', 'tipo_id'], equipamento_tipos: ['equipamento_id', 'tipo_id'],
  empresa_obras: ['empresa_id', 'obra_id'],
}
const ACAO = { incluiu: 'Incluiu', alterou: 'Alterou', excluiu: 'Excluiu' }

const valor = (v) => {
  if (v === null || v === undefined || v === '') return '—'
  if (v === true) return 'Sim'
  if (v === false) return 'Não'
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return dataBR(v)
  return String(v)
}

// Lista legível: ["Vencimento: 10/01/2027 → 10/03/2027", ...]
export function descreverMudancas(a) {
  const ocultos = OCULTAR[a.tabela] ?? []
  return Object.entries(a.mudancas ?? {})
    .filter(([k]) => !ocultos.includes(k) && !(k === 'cracha_codigo' && a.acao !== 'alterou'))
    .map(([k, v]) => k === 'cracha_codigo' ? 'Crachá: novo código gerado (o anterior deixou de valer)' : `${CAMPO[k] ?? k}: ${a.acao === 'alterou' && Array.isArray(v) ? `${valor(v[0])} → ${valor(v[1])}` : valor(v)}`)
}

export function diasAtras(n) {
  const d = new Date(); d.setDate(d.getDate() - n)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

export default function Historico() {
  const [de, setDe] = useState(diasAtras(30))
  const [ate, setAte] = useState(hojeISO())
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState('')
  const [usuario, setUsuario] = useState('')
  const [cadastro, setCadastro] = useState('')
  const [acao, setAcao] = useState('')
  const [busca, setBusca] = useState('')

  useEffect(() => {
    let vivo = true
    setLista(null); setErro('')
    const fim = new Date(`${ate}T00:00:00`); fim.setDate(fim.getDate() + 1)
    buscarTudo(() => supabase.from('auditoria')
      .select('id, quando, usuario_nome, tabela, acao, resumo, mudancas')
      .gte('quando', new Date(`${de}T00:00:00`).toISOString()).lt('quando', fim.toISOString())
      .order('quando', { ascending: false }).order('id', { ascending: false }))
      .then(({ data, error }) => {
        if (!vivo) return
        if (error) setErro(traduzErro(error))
        setLista(data ?? [])
      })
    return () => { vivo = false }
  }, [de, ate])

  const usuarios = useMemo(() => [...new Set((lista ?? []).map((a) => a.usuario_nome))].sort(), [lista])

  const itens = useMemo(() => {
    const s = busca.toLowerCase()
    return (lista ?? [])
      .filter((a) => !usuario || a.usuario_nome === usuario)
      .filter((a) => !cadastro || a.tabela === cadastro)
      .filter((a) => !acao || a.acao === acao)
      .filter((a) => !s || `${a.resumo} ${descreverMudancas(a).join(' ')}`.toLowerCase().includes(s))
  }, [lista, usuario, cadastro, acao, busca])

  const quando = (q) => new Date(q).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

  function baixar() {
    baixarCSV(`historico-alteracoes-${de}-a-${ate}.csv`, [
      ['Data e hora', 'Usuário', 'Ação', 'Cadastro', 'Item', 'O que mudou'],
      ...itens.map((a) => [quando(a.quando), a.usuario_nome, ACAO[a.acao], CADASTRO[a.tabela] ?? a.tabela, a.resumo, descreverMudancas(a).join(' | ')]),
    ])
  }

  return (
    <>
      <h2>Histórico de alterações</h2>
      <p className="sub">Quem incluiu, alterou ou excluiu cada cadastro e documento, e quando. Registrado automaticamente; ninguém edita nem apaga.</p>
      <div className="tools">
        <label className="linha-painel">De <input type="date" value={de} max={ate} onChange={(e) => e.target.value && setDe(e.target.value)} /></label>
        <label className="linha-painel">Até <input type="date" value={ate} min={de} onChange={(e) => e.target.value && setAte(e.target.value)} /></label>
        <select aria-label="Usuário" value={usuario} onChange={(e) => setUsuario(e.target.value)}>
          <option value="">Todos os usuários</option>
          {usuarios.map((u) => <option key={u}>{u}</option>)}
        </select>
        <select aria-label="Cadastro" value={cadastro} onChange={(e) => setCadastro(e.target.value)}>
          <option value="">Todos os cadastros</option>
          {Object.entries(CADASTRO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Ação" value={acao} onChange={(e) => setAcao(e.target.value)}>
          <option value="">Todas as ações</option>
          {Object.entries(ACAO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="tools">
        <input type="search" placeholder="Buscar nome, documento ou valor" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <button onClick={baixar} disabled={!itens.length}><IconFileSpreadsheet size={18} stroke={1.75} aria-hidden="true" /> Baixar planilha</button>
      </div>

      {erro && <p className="erro" role="alert">{erro}</p>}
      {lista === null ? <p className="mut">Carregando…</p> : itens.length === 0 ? (
        <p className="vazio card">Nenhuma alteração nesse período com esses filtros.</p>
      ) : (
        <>
          <p className="mut peq">{itens.length} {itens.length === 1 ? 'alteração' : 'alterações'}</p>
          <table className="stack hist-tab">
            <thead><tr><th>Data e hora</th><th>Usuário</th><th>Ação</th><th>Item</th><th>O que mudou</th></tr></thead>
            <tbody>
              {itens.map((a) => (
                <tr key={a.id}>
                  <td data-l="Data e hora">{quando(a.quando)}</td>
                  <td data-l="Usuário">{a.usuario_nome}</td>
                  <td data-l="Ação"><span className={`acao-${a.acao}`}>{ACAO[a.acao]}</span></td>
                  <td data-l="Item"><b>{a.resumo}</b><br /><span className="mut peq">{CADASTRO[a.tabela] ?? a.tabela}</span></td>
                  <td data-l="O que mudou">
                    <ul className="mudancas">{descreverMudancas(a).map((m, n) => <li key={n}>{m}</li>)}</ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}
