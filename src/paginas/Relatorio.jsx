import { useEffect, useMemo, useState } from 'react'
import { IconPrinter, IconFileSpreadsheet } from '@tabler/icons-react'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { useDados, buscarTudo } from '../dados'
import { Pill } from '../componentes'
import { ALVO, SITUACAO, baixarCSV, dataBR, hojeISO, mesesTxt, urlLogo } from '../lib'

// Relatório para fiscalização e auditoria: resumo + detalhe por empresa.
// "Gerar PDF" usa a impressão do navegador (estilos @media print em estilo.css);
// "Baixar planilha" gera um CSV que abre direto no Excel.

const ORDEM_ALVO = { empresa: 0, obra: 1, equipamento: 2, colaborador: 3 }
const PENDENCIAS = ['venc', 'pend', 'crit']

export default function Relatorio() {
  const { perfil } = useAuth()
  const { obrigacoesTodas, obras, empresaObras, carregando, obraSel } = useDados()
  const [extra, setExtra] = useState(null)
  const [obra, setObra] = useState(obraSel)
  const [empresa, setEmpresa] = useState('')
  const [alvo, setAlvo] = useState('')
  const [escopo, setEscopo] = useState('tudo')
  const [comNA, setComNA] = useState(true)

  useEffect(() => {
    let vivo = true
    Promise.all([
      supabase.from('empresas').select('id, nome, cnpj, propria').order('nome'),
      buscarTudo(() => supabase.from('colaboradores').select('id, cpf, empresa_id, funcoes(nome)').order('id')),
      supabase.from('nao_aplica').select('tipo_id, ref_id, motivo'),
      supabase.from('tipos_documento').select('id, ordem'),
      supabase.from('contas').select('razao_social, nome_fantasia, cnpj').eq('id', perfil.conta_id).maybeSingle(),
    ]).then(([em, co, na, ti, ct]) => {
      if (!vivo) return
      setExtra({
        empresas: em.data ?? [],
        colab: new Map((co.data ?? []).map((c) => [c.id, c])),
        motivo: new Map((na.data ?? []).map((n) => [n.tipo_id + n.ref_id, n.motivo])),
        ordem: new Map((ti.data ?? []).map((t) => [t.id, t.ordem ?? 1000])),
        conta: ct.data ?? perfil.contas ?? {},
      })
    })
    return () => { vivo = false }
  }, [perfil.conta_id, perfil.contas])

  const propria = extra?.empresas.find((e) => e.propria)

  // A que empresa cada exigência pertence (obras e equipamentos são da empresa própria)
  const empresaDe = (i) => {
    if (i.alvo === 'colaborador') return extra.colab.get(i.ref_id)?.empresa_id ?? 'sem'
    if (i.alvo === 'empresa') return i.empresa_id
    return propria?.id ?? 'sem'
  }

  const itens = useMemo(() => {
    if (!extra) return []
    return obrigacoesTodas
      .filter((i) => obra === 'todas' || i.obra_id === obra ||
        (i.alvo === 'empresa' && empresaObras.some((v) => v.empresa_id === i.empresa_id && v.obra_id === obra)))
      .filter((i) => !alvo || i.alvo === alvo)
      .filter((i) => !empresa || empresaDe(i) === empresa)
      .filter((i) => (escopo === 'pendencias' ? PENDENCIAS.includes(i.situacao) : comNA || i.situacao !== 'na'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extra, obrigacoesTodas, empresaObras, obra, alvo, empresa, escopo, comNA])

  // Resumo (N/A fica fora do total exigido)
  const resumo = useMemo(() => {
    const c = { venc: 0, pend: 0, crit: 0, aten: 0, ok: 0, na: 0 }
    itens.forEach((i) => { c[i.situacao]++ })
    const exigidos = itens.length - c.na
    const validos = c.ok + c.aten + c.crit
    return { ...c, exigidos, validos, pct: exigidos ? Math.round((validos / exigidos) * 100) : 100 }
  }, [itens])

  // Seções: empresa própria, contratadas (A-Z), sem empresa
  const secoes = useMemo(() => {
    if (!extra) return []
    const grupos = new Map()
    itens.forEach((i) => {
      const k = empresaDe(i)
      if (!grupos.has(k)) grupos.set(k, [])
      grupos.get(k).push(i)
    })
    const ord = (i) => extra.ordem.get(i.tipo_id) ?? 1000
    return [...grupos.entries()]
      .map(([id, lista]) => ({
        empresa: extra.empresas.find((e) => e.id === id) ?? { id, nome: 'Colaboradores sem empresa' },
        lista: lista.sort((a, b) => ORDEM_ALVO[a.alvo] - ORDEM_ALVO[b.alvo] ||
          a.ref_nome.localeCompare(b.ref_nome, 'pt-BR') || ord(a) - ord(b) || a.tipo_nome.localeCompare(b.tipo_nome, 'pt-BR')),
      }))
      .sort((a, b) => (b.empresa.propria ? 1 : 0) - (a.empresa.propria ? 1 : 0) ||
        (a.empresa.id === 'sem') - (b.empresa.id === 'sem') || a.empresa.nome.localeCompare(b.empresa.nome, 'pt-BR'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extra, itens])

  if (carregando || !extra) return <p className="mut">Carregando…</p>

  const conta = extra.conta
  // Emitido pela contratada: o cabeçalho é dela (nome e CNPJ); a construtora aparece como contratante
  const contratada = perfil.papel === 'terceirizada'
  const minhaEmpresa = contratada ? extra.empresas.find((e) => e.id === perfil.empresa_id) : null
  const emissor = contratada ? { nome: minhaEmpresa?.nome ?? '', cnpj: minhaEmpresa?.cnpj } : { nome: conta.razao_social || conta.nome_fantasia, cnpj: conta.cnpj }
  const nomeObra = (id) => obras.find((o) => o.id === id)?.nome
  const detalhe = (i) => {
    if (i.alvo === 'colaborador') {
      const c = extra.colab.get(i.ref_id)
      return [c?.funcoes?.nome, c?.cpf && `CPF ${c.cpf}`, nomeObra(i.obra_id)].filter(Boolean).join(' · ')
    }
    if (i.alvo === 'equipamento') return ['Equipamento', nomeObra(i.obra_id)].filter(Boolean).join(' · ')
    if (i.alvo === 'obra') return 'Obra'
    return 'Documentos da empresa'
  }
  const emitidoEm = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  const filtros = [
    obra === 'todas' ? 'Todas as obras' : `Obra: ${nomeObra(obra)}`,
    empresa ? `Empresa: ${extra.empresas.find((e) => e.id === empresa)?.nome ?? 'Sem empresa'}` : 'Todas as empresas',
    alvo ? `Vínculo: ${ALVO[alvo]}` : 'Todos os vínculos',
    escopo === 'pendencias' ? 'Só pendências (vencidos, sem registro e vencendo em até 30 dias)' : comNA ? 'Todas as situações' : 'Todas as situações, exceto N/A',
  ].join(' · ')

  function gerarPDF() {
    const titulo = document.title
    const quem = (emissor.nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
    document.title = `Relatorio-SST-${quem ? quem + '-' : ''}${hojeISO()}` // vira o nome sugerido do PDF
    window.addEventListener('afterprint', () => { document.title = titulo }, { once: true })
    window.print()
  }

  function baixarPlanilha() {
    const cab = ['Empresa', 'CNPJ da empresa', 'Vínculo', 'Item', 'Função', 'CPF', 'Obra', 'Documento', 'Base legal',
      'Periodicidade (meses)', 'Emissão', 'Vencimento', 'Dias para vencer', 'Situação', 'Motivo (N/A)']
    const linhas = secoes.flatMap(({ empresa: e, lista }) => lista.map((i) => {
      const c = i.alvo === 'colaborador' ? extra.colab.get(i.ref_id) : null
      return [e.nome, e.cnpj ?? '', ALVO[i.alvo], i.ref_nome, c?.funcoes?.nome ?? '', c?.cpf ?? '', nomeObra(i.obra_id) ?? '',
        i.tipo_nome, i.base_legal ?? '', i.meses, i.emissao ? dataBR(i.emissao) : '', i.vencimento ? dataBR(i.vencimento) : '',
        i.situacao === 'na' || i.dias == null ? '' : i.dias, SITUACAO[i.situacao],
        i.situacao === 'na' ? extra.motivo.get(i.tipo_id + i.ref_id) ?? '' : '']
    }))
    baixarCSV(`relatorio-sst-${hojeISO()}.csv`, [cab, ...linhas])
  }

  return (
    <>
      <div className="nao-imprimir">
        <h2>Relatório para fiscalização</h2>
        <p className="sub">Relatório para fiscalização e auditoria: situação de cada documento exigido, com resumo de conformidade.</p>
        <div className="tools">
          <select aria-label="Obra" value={obra} onChange={(e) => setObra(e.target.value)}>
            <option value="todas">Todas as obras</option>
            {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
          </select>
          {extra.empresas.length > 1 && (
            <select aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
              <option value="">Todas as empresas</option>
              {[...extra.empresas].sort((a, b) => b.propria - a.propria).map((e) => <option key={e.id} value={e.id}>{e.nome}{e.propria ? ' (própria)' : ''}</option>)}
            </select>
          )}
          <select aria-label="Vínculo" value={alvo} onChange={(e) => setAlvo(e.target.value)}>
            <option value="">Todos os vínculos</option>
            {Object.entries(ALVO).map(([k, v]) => <option key={k} value={k}>{k === 'empresa' ? 'Empresa' : v}</option>)}
          </select>
          <select aria-label="Situações" value={escopo} onChange={(e) => setEscopo(e.target.value)}>
            <option value="tudo">Todas as situações</option>
            <option value="pendencias">Só pendências</option>
          </select>
          {escopo === 'tudo' && (
            <label className="linha-painel"><input type="checkbox" checked={comNA} onChange={(e) => setComNA(e.target.checked)} /> Incluir "Não se aplica"</label>
          )}
        </div>
        <div className="tools">
          <button className="pri" onClick={gerarPDF} disabled={!itens.length}><IconPrinter size={18} stroke={1.75} aria-hidden="true" /> Gerar PDF</button>
          <button onClick={baixarPlanilha} disabled={!itens.length}><IconFileSpreadsheet size={18} stroke={1.75} aria-hidden="true" /> Baixar planilha</button>
          <span className="mut peq">No PDF, escolha "Salvar como PDF" como destino da impressão.</span>
        </div>
      </div>

      <article className="relatorio">
        <div className="rel-cab">
          <div>
            {perfil.contas?.logo_path && !contratada
              ? <img src={urlLogo(perfil.contas.logo_path)} alt="" className="rel-logo" />
              : <p className="marca rel-marca">Doc<span>Update</span></p>}
          </div>
          <div className="rel-ident">
            <h1>Relatório de documentos de SST</h1>
            <p><b>{emissor.nome}</b>{emissor.cnpj && <> · CNPJ {emissor.cnpj}</>}</p>
            {contratada && <p className="mut peq">Contratante: {conta.razao_social || conta.nome_fantasia}{conta.cnpj && ` · CNPJ ${conta.cnpj}`}</p>}
            <p className="mut peq">Emitido em {emitidoEm} por {perfil.nome || perfil.email}</p>
            <p className="mut peq">{filtros}</p>
          </div>
        </div>

        <section className="rel-resumo" aria-label="Resumo">
          <div className="rel-kpi destaque"><b>{resumo.pct}%</b><span>documentos válidos ({resumo.validos} de {resumo.exigidos})</span></div>
          <div className="rel-kpi"><b className="venc">{resumo.venc}</b><span>Vencidos</span></div>
          <div className="rel-kpi"><b className="pend">{resumo.pend}</b><span>Sem registro</span></div>
          <div className="rel-kpi"><b className="crit">{resumo.crit}</b><span>Vencem em até 30 dias</span></div>
          <div className="rel-kpi"><b className="ok">{resumo.ok + resumo.aten}</b><span>Em dia</span></div>
          {resumo.na > 0 && <div className="rel-kpi"><b className="na">{resumo.na}</b><span>Não se aplica</span></div>}
        </section>

        {secoes.length === 0 && <p className="vazio card">Nenhum documento com esses filtros.</p>}

        {secoes.map(({ empresa: e, lista }) => {
          const exig = lista.filter((i) => i.situacao !== 'na')
          const val = exig.filter((i) => ['ok', 'aten', 'crit'].includes(i.situacao)).length
          return (
            <section key={e.id} className="rel-secao">
              <h3>
                {e.nome}
                <span className="mut peq"> · {e.id === 'sem' ? 'sem empresa vinculada' : e.propria ? 'Empresa própria' : 'Contratada'}{e.cnpj && ` · CNPJ ${e.cnpj}`} · {val} de {exig.length} válidos</span>
              </h3>
              <table className="rel-tab">
                <colgroup><col style={{ width: '27%' }} /><col style={{ width: '25%' }} /><col style={{ width: '11%' }} /><col style={{ width: '10%' }} /><col style={{ width: '10%' }} /><col style={{ width: '17%' }} /></colgroup>
                <thead>
                  <tr><th>Vinculado a</th><th>Documento</th><th>Periodicidade</th><th>Emissão</th><th>Vencimento</th><th>Situação</th></tr>
                </thead>
                <tbody>
                  {lista.map((i, n) => {
                    const novo = n === 0 || lista[n - 1].ref_id !== i.ref_id
                    return (
                      <tr key={i.tipo_id + i.ref_id} className={novo ? 'rel-novo' : ''}>
                        <td>{novo && <><b>{i.ref_nome}</b><br /><span className="mut peq">{detalhe(i)}</span></>}</td>
                        <td>{i.tipo_nome}{i.base_legal && <><br /><span className="mut peq">{i.base_legal}</span></>}</td>
                        <td>{mesesTxt(i.meses)}</td>
                        <td>{dataBR(i.emissao)}</td>
                        <td>{dataBR(i.vencimento)}</td>
                        <td>
                          <Pill s={i.situacao} />
                          {i.situacao === 'na' && extra.motivo.get(i.tipo_id + i.ref_id) && <><br /><span className="mut peq">{extra.motivo.get(i.tipo_id + i.ref_id)}</span></>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
          )
        })}

        <p className="rel-rodape mut peq">
          Situação calculada em {dataBR(hojeISO())} pelo DocUpdate a partir do último registro de cada documento.
          "Válido" = vigente na data de emissão do relatório. Itens "Não se aplica" não entram no total exigido.
        </p>
      </article>
    </>
  )
}
