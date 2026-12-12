import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { Dialogo } from '../componentes'
import { traduzErro, diasRestantes, MODULOS } from '../lib'

const SITUACOES = { teste: 'Teste', ativa: 'Ativa', inadimplente: 'Pagamento pendente', cancelada: 'Cancelada' }
const reais = (centavos) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—')
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)

// Painel do dono da plataforma (DocUpdate): clientes, planos e período de teste
export default function Plataforma() {
  const [contas, setContas] = useState([])
  const [planos, setPlanos] = useState([])
  const [diasTeste, setDiasTeste] = useState(7)
  const [modelo, setModelo] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [editandoPlano, setEditandoPlano] = useState(null) // null | {} (novo) | plano
  const [filtro, setFiltro] = useState('')
  const [contaModelo, setContaModelo] = useState('')
  const [salvos, setSalvos] = useState([])

  const carregar = useCallback(async () => {
    const [c, p, cfg, ms] = await Promise.all([
      supabase.rpc('plataforma_contas'),
      supabase.from('planos').select('*').order('ordem').order('preco_centavos'),
      supabase.from('plataforma_config').select('dias_teste, conta_modelo, modelo_salvo').maybeSingle(),
      supabase.from('modelos_salvos').select('id, nome, criado_em').order('criado_em'),
    ])
    const falha = c.error || p.error || cfg.error || ms.error
    if (falha) setErro(traduzErro(falha))
    setContas(c.data ?? []); setPlanos(p.data ?? []); setDiasTeste(cfg.data?.dias_teste ?? 7); setContaModelo(cfg.data?.conta_modelo ?? ''); setSalvos(ms.data ?? [])
    setModelo(cfg.data?.modelo_salvo ? `salvo:${cfg.data.modelo_salvo}` : cfg.data?.conta_modelo ? 'conta' : '')
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function alterarConta(id, mudancas, msg) {
    setErro(''); setAviso('')
    const { error } = await supabase.from('contas').update(mudancas).eq('id', id)
    if (error) return setErro(traduzErro(error))
    if (msg) setAviso(msg)
    carregar()
  }

  async function salvarModelo(valor) {
    setErro(''); setAviso('')
    const salvo = valor.startsWith('salvo:') ? valor.slice(6) : null
    const { error } = await supabase.from('plataforma_config').update({ modelo_salvo: salvo }).eq('id', true)
    if (error) return setErro(traduzErro(error))
    const c = contas.find((x) => x.id === contaModelo)
    setAviso(salvo ? `Clientes novos vão começar com o modelo "${salvos.find((m) => m.id === salvo)?.nome}".`
      : `Clientes novos vão começar com as matrizes atuais de ${c?.nome_fantasia || c?.razao_social}.`)
    carregar()
  }

  async function salvarDiasTeste(v) {
    const n = parseInt(v, 10)
    if (Number.isNaN(n) || n < 0 || n > 90 || n === diasTeste) return
    const { error } = await supabase.from('plataforma_config').update({ dias_teste: n }).eq('id', true)
    if (error) return setErro(traduzErro(error))
    setAviso(`Novos clientes passam a ter ${n} dias de teste.`); carregar()
  }

  const conta = (n) => (n === 1 ? '1 conta' : `${n} contas`)
  const resumo = Object.keys(SITUACOES).map((k) => [k, contas.filter((c) => c.situacao === k).length])
  const visiveis = contas.filter((c) => !filtro || `${c.razao_social} ${c.nome_fantasia ?? ''} ${c.cnpj ?? ''} ${c.responsavel_email ?? ''}`.toLowerCase().includes(filtro.toLowerCase()))

  return (
    <>
      <h2>Plataforma</h2>
      <p className="sub">Área da DocUpdate: clientes, planos, adicionais (R$ 50/mês cada) e período de teste. Os dados internos de cada cliente (obras, colaboradores, documentos) não aparecem aqui.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {aviso && <p className="ok-msg" role="status">{aviso}</p>}

      <div className="kpis">
        <div className="kpi n"><div className="num">{contas.length}</div><small>Clientes</small></div>
        {resumo.map(([k, n]) => <div key={k} className={`kpi ${k === 'inadimplente' ? 'o' : k === 'cancelada' ? 'r' : k === 'ativa' ? 'g' : ''}`}><div className="num">{n}</div><small>{SITUACOES[k]}</small></div>)}
      </div>

      <section className="secao">
        <h3>Clientes</h3>
        <div className="tools"><input type="search" placeholder="Buscar por nome, CNPJ ou e-mail" aria-label="Buscar cliente" value={filtro} onChange={(e) => setFiltro(e.target.value)} /></div>
        {visiveis.length === 0 ? <p className="vazio card">Nenhum cliente{filtro ? ' com essa busca' : ''}.</p> : (
          <table className="stack">
            <thead><tr><th>Cliente</th><th>Responsável</th><th>Uso</th><th>Situação</th><th>Plano</th><th>Adicionais</th><th>Teste até</th><th>Desde</th></tr></thead>
            <tbody>
              {visiveis.map((c) => {
                const dias = c.situacao === 'teste' ? diasRestantes(c.teste_ate) : null
                return (
                  <tr key={c.id} className={c.situacao === 'cancelada' ? 'desligado' : ''}>
                    <td data-l="Cliente"><b>{c.nome_fantasia || c.razao_social}</b>{c.nome_fantasia && <><br /><span className="mut peq">{c.razao_social}</span></>}<br /><span className="mut peq">{c.cnpj || 'sem CNPJ'}{c.cidade ? ` · ${c.cidade}/${c.uf ?? ''}` : ''}</span></td>
                    <td data-l="Responsável">{c.responsavel_nome || '—'}<br /><span className="mut peq">{c.responsavel_email || ''}{c.telefone ? ` · ${c.telefone}` : ''}</span></td>
                    <td data-l="Uso"><span className="peq">{c.usuarios} usuários · {c.obras} obras · {c.colaboradores} colaboradores</span><br /><span className="mut peq">Último acesso: {dataBR(c.ultimo_acesso)}</span></td>
                    <td data-l="Situação">
                      <select aria-label={`Situação de ${c.razao_social}`} value={c.situacao} onChange={(e) => alterarConta(c.id, { situacao: e.target.value }, `Situação de ${c.razao_social} alterada.`)}>
                        {Object.entries(SITUACOES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </td>
                    <td data-l="Plano">
                      <select aria-label={`Plano de ${c.razao_social}`} value={c.plano ?? ''} onChange={(e) => alterarConta(c.id, { plano: e.target.value || null }, `Plano de ${c.razao_social} alterado.`)}>
                        <option value="">Sem plano</option>
                        {planos.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.ativo ? '' : ' (inativo)'}</option>)}
                      </select>
                    </td>
                    <td data-l="Adicionais">
                      {Object.entries(MODULOS).map(([k, v]) => (
                        <label key={k} className="check peq"><input type="checkbox" checked={(c.modulos ?? []).includes(k)}
                          onChange={(e) => alterarConta(c.id, { modulos: e.target.checked ? [...(c.modulos ?? []), k] : (c.modulos ?? []).filter((x) => x !== k) },
                            `${v} ${e.target.checked ? 'ligado' : 'desligado'} para ${c.razao_social}.`)} /> {v}</label>
                      ))}
                      {c.situacao === 'teste' && <span className="mut peq">No teste, todos ficam ligados.</span>}
                    </td>
                    <td data-l="Teste até">
                      <input type="date" aria-label={`Fim do teste de ${c.razao_social}`} defaultValue={c.teste_ate ?? ''} key={c.teste_ate ?? ''}
                        onBlur={(e) => e.target.value !== (c.teste_ate ?? '') && alterarConta(c.id, { teste_ate: e.target.value || null }, `Teste de ${c.razao_social} ajustado.`)} />
                      {dias != null && <><br /><span className={`peq ${dias < 0 ? 'erro' : 'mut'}`}>{dias < 0 ? 'vencido' : dias === 0 ? 'termina hoje' : `faltam ${dias} dias`}</span></>}
                    </td>
                    <td data-l="Desde">{dataBR(c.criado_em)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <p className="mut peq">{conta(contas.length)} no total. Mudar a situação para "Pagamento pendente" ou "Cancelada" bloqueia o acesso do cliente na hora (o admin dele ainda vê Minha conta).</p>
      </section>

      <section className="secao">
        <h3>Planos</h3>
        <div className="tools"><button className="pri" onClick={() => setEditandoPlano({})}>Novo plano</button></div>
        {planos.length === 0 ? <p className="vazio card">Nenhum plano cadastrado ainda.</p> : (
          <table className="stack">
            <thead><tr><th>Plano</th><th>Preço</th><th>Limites</th><th>Clientes</th><th>Situação</th><th></th></tr></thead>
            <tbody>
              {planos.map((p) => (
                <tr key={p.id} className={p.ativo ? '' : 'desligado'}>
                  <td data-l="Plano"><b>{p.nome}</b>{p.descricao && <><br /><span className="mut peq">{p.descricao}</span></>}</td>
                  <td data-l="Preço">{reais(p.preco_centavos)}<span className="mut peq"> /{p.periodicidade === 'anual' ? 'ano' : 'mês'}</span></td>
                  <td data-l="Limites"><span className="peq">{p.limite_obras ? `${p.limite_obras} obras` : 'obras ilimitadas'} · {p.limite_usuarios ? `${p.limite_usuarios} usuários` : 'usuários ilimitados'}</span></td>
                  <td data-l="Clientes">{contas.filter((c) => c.plano === p.id).length}</td>
                  <td data-l="Situação">{p.ativo ? 'À venda' : 'Fora de venda'}</td>
                  <td data-l=""><button className="sm" onClick={() => setEditandoPlano(p)}>Editar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="secao">
        <h3>Período de teste</h3>
        <label className="check">Clientes novos ganham
          <input type="number" min="0" max="90" className="curto" defaultValue={diasTeste} key={diasTeste} aria-label="Dias de teste grátis" onBlur={(e) => salvarDiasTeste(e.target.value)} />
          dias de teste grátis.</label>
        <p className="mut peq">Vale para quem se cadastrar daqui em diante. Para um cliente específico, ajuste a data "Teste até" na tabela acima.</p>
      </section>

      <section className="secao">
        <h3>Modelo de matrizes para clientes novos</h3>
        <label className="check">Cliente novo começa com
          <select value={modelo} onChange={(e) => salvarModelo(e.target.value)} aria-label="Modelo de matrizes">
            {contaModelo && <option value="conta">{(() => { const c = contas.find((x) => x.id === contaModelo); return `${c?.nome_fantasia || c?.razao_social || 'Conta modelo'} (atual)` })()}</option>}
            {salvos.map((m) => <option key={m.id} value={`salvo:${m.id}`}>{m.nome} (salvo em {dataBR(m.criado_em.slice(0, 10))})</option>)}
          </select>
        </label>
        <p className="mut peq">Copia os tipos de documento (validade, avisos, ordem e "impede o trabalho"), as funções e a matriz função × exigências. <b>(atual)</b> = como a conta está no momento do cadastro; <b>salvo</b> = a cópia fixa daquela data, mesmo que a conta mude depois. Não copia colaboradores, obras, empresas nem documentos. Quem já é cliente não muda.</p>
      </section>

      <FormPlano plano={editandoPlano} existentes={planos} onFechar={() => setEditandoPlano(null)}
        onSalvo={(msg) => { setAviso(msg); setEditandoPlano(null); carregar() }} />
    </>
  )
}

function FormPlano({ plano, existentes, onFechar, onSalvo }) {
  const novo = plano && !plano.id
  const [f, setF] = useState({})
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    if (!plano) return
    setErro('')
    setF({
      nome: plano.nome ?? '', descricao: plano.descricao ?? '',
      preco: plano.preco_centavos != null ? (plano.preco_centavos / 100).toFixed(2).replace('.', ',') : '',
      periodicidade: plano.periodicidade ?? 'mensal',
      limite_obras: plano.limite_obras ?? '', limite_usuarios: plano.limite_usuarios ?? '',
      ativo: plano.ativo ?? true, ordem: plano.ordem ?? existentes.length,
    })
  }, [plano]) // eslint-disable-line react-hooks/exhaustive-deps

  const campo = (k) => ({ value: f[k] ?? '', onChange: (e) => setF((x) => ({ ...x, [k]: e.target.value })) })

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    const preco = Math.round(parseFloat(String(f.preco).replace(/\./g, '').replace(',', '.')) * 100)
    if (Number.isNaN(preco) || preco < 0) return setErro('Preço inválido. Ex.: 149,90')
    const inteiro = (v) => (v === '' || v == null ? null : Math.max(1, parseInt(v, 10)))
    const dados = {
      nome: f.nome.trim(), descricao: f.descricao.trim() || null, preco_centavos: preco, periodicidade: f.periodicidade,
      limite_obras: inteiro(f.limite_obras), limite_usuarios: inteiro(f.limite_usuarios), ativo: f.ativo, ordem: Number(f.ordem) || 0,
    }
    setSalvando(true)
    let res
    if (novo) {
      const id = slug(f.nome)
      if (!id) { setSalvando(false); return setErro('Informe o nome do plano.') }
      if (existentes.some((p) => p.id === id)) { setSalvando(false); return setErro('Já existe um plano com esse nome.') }
      res = await supabase.from('planos').insert({ id, ...dados })
    } else {
      res = await supabase.from('planos').update(dados).eq('id', plano.id)
    }
    setSalvando(false)
    if (res.error) return setErro(traduzErro(res.error))
    onSalvo(novo ? `Plano ${dados.nome} criado.` : `Plano ${dados.nome} atualizado.`)
  }

  return (
    <Dialogo aberto={Boolean(plano)} onFechar={onFechar} titulo={novo ? 'Novo plano' : 'Editar plano'}>
      {plano && (
        <form className="form" onSubmit={salvar}>
          <label>Nome<input type="text" required {...campo('nome')} /></label>
          <label>Descrição (aparece para o cliente)<input type="text" placeholder="Ex.: Para construtoras com até 3 obras" {...campo('descricao')} /></label>
          <label>Preço (R$)<input type="text" inputMode="decimal" required placeholder="149,90" {...campo('preco')} /></label>
          <label>Cobrança<select {...campo('periodicidade')}><option value="mensal">Mensal</option><option value="anual">Anual</option></select></label>
          <label>Limite de obras ativas (vazio = ilimitado)<input type="number" min="1" {...campo('limite_obras')} /></label>
          <label>Limite de usuários (vazio = ilimitado)<input type="number" min="1" {...campo('limite_usuarios')} /></label>
          <label>Ordem na página de planos<input type="number" {...campo('ordem')} /></label>
          <label className="check"><input type="checkbox" checked={Boolean(f.ativo)} onChange={(e) => setF((x) => ({ ...x, ativo: e.target.checked }))} /> À venda (aparece para novos clientes)</label>
          {!novo && <p className="mut peq">Mudar o preço vale para novas assinaturas. Quem já assina continua no valor contratado até a troca na Pagar.me (etapa 3).</p>}
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acts">
            <button type="button" onClick={onFechar}>Cancelar</button>
            <button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </form>
      )}
    </Dialogo>
  )
}
