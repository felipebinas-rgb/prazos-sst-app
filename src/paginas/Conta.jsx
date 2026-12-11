import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { traduzErro, digitos, mascara, cnpjValido, cpfValido, UFS, urlLogo, MODULOS, temModulo } from '../lib'

const CAMPOS = ['razao_social', 'nome_fantasia', 'cnpj', 'inscricao_estadual', 'inscricao_municipal',
  'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'telefone', 'email_financeiro',
  'responsavel_nome', 'responsavel_cpf', 'responsavel_cargo', 'responsavel_email', 'responsavel_telefone']

export const SITUACAO_CONTA = {
  teste: 'Período de teste',
  ativa: 'Ativa',
  inadimplente: 'Pagamento pendente',
  cancelada: 'Cancelada',
}

export default function Conta() {
  const { perfil, recarregarPerfil } = useAuth()
  const [conta, setConta] = useState(null)
  const [form, setForm] = useState({})
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [buscandoCep, setBuscandoCep] = useState(false)

  useEffect(() => {
    supabase.from('contas').select('*').eq('id', perfil.conta_id).single().then(({ data, error }) => {
      if (error) return setErro(traduzErro(error))
      setConta(data)
      setForm(Object.fromEntries(CAMPOS.map((k) => [k, data[k] ?? ''])))
    })
  }, [perfil.conta_id])

  const campo = (k, fmt) => ({
    value: form[k] ?? '',
    onChange: (e) => setForm((f) => ({ ...f, [k]: fmt ? fmt(e.target.value) : e.target.value })),
  })

  async function buscarCep() {
    const cep = digitos(form.cep)
    if (cep.length !== 8) return
    setBuscandoCep(true)
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`).then((x) => x.json())
      if (r.erro) setErro('CEP não encontrado. Preencha o endereço manualmente.')
      else {
        setErro('')
        setForm((f) => ({
          ...f,
          logradouro: r.logradouro || f.logradouro,
          bairro: r.bairro || f.bairro,
          cidade: r.localidade || f.cidade,
          uf: r.uf || f.uf,
          complemento: f.complemento || r.complemento || '',
        }))
      }
    } catch {
      setErro('Não foi possível consultar o CEP agora. Preencha o endereço manualmente.')
    }
    setBuscandoCep(false)
  }

  async function salvar(e) {
    e.preventDefault()
    setErro(''); setAviso('')
    if (!form.razao_social?.trim()) return setErro('Informe a razão social.')
    if (form.cnpj && !cnpjValido(form.cnpj)) return setErro('CNPJ inválido. Confira os números.')
    if (form.responsavel_cpf && !cpfValido(form.responsavel_cpf)) return setErro('CPF do responsável inválido. Confira os números.')
    setSalvando(true)
    const dados = Object.fromEntries(CAMPOS.map((k) => [k, (form[k] ?? '').toString().trim() || null]))
    const { error } = await supabase.from('contas').update(dados).eq('id', perfil.conta_id)
    setSalvando(false)
    if (error) {
      return setErro(/contas_cnpj_unico|duplicate/i.test(error.message)
        ? 'Este CNPJ já está cadastrado em outra conta.'
        : traduzErro(error))
    }
    setAviso('Dados salvos.')
    recarregarPerfil()
  }

  if (!conta) return erro ? <p className="erro" role="alert">{erro}</p> : <p className="mut">Carregando…</p>

  return (
    <>
      <h2>Minha conta</h2>
      <p className="sub">Dados cadastrais da empresa contratante. Usados na assinatura, nas cobranças e nas notas fiscais.</p>

      <section className="card assinatura">
        <div>
          <span className="mut peq">Assinatura</span>
          <b>{SITUACAO_CONTA[conta.situacao] ?? conta.situacao}</b>
          {conta.plano && <span className="mut peq">Plano {conta.plano}</span>}
          {conta.situacao === 'teste' && conta.teste_ate && <span className="mut peq">Teste até {conta.teste_ate.split('-').reverse().join('/')}</span>}
          <span className="mut peq">Adicionais (R$ 50/mês cada): {Object.entries(MODULOS).map(([k, v]) => `${v} ${temModulo(conta, k) ? '✓' : '(não contratado)'}`).join(' · ')}{conta.situacao === 'teste' ? '. No teste grátis, todos estão liberados.' : ''}</span>
        </div>
        <span className="mut peq">O pagamento por cartão será liberado em breve nesta página.</span>
      </section>

      <LogoDaConta conta={conta} onMudou={(logo_path) => { setConta((c) => ({ ...c, logo_path })); recarregarPerfil() }} />

      <form className="form conta-form" onSubmit={salvar}>
        <fieldset>
          <legend>Empresa</legend>
          <p className="mut peq">O nome fantasia (ou a razão social) e o CNPJ também identificam a sua empresa na equipe e nos documentos. Não é preciso cadastrá-la em Empresas.</p>
          <label className="col-2">Razão social *<input type="text" required {...campo('razao_social')} /></label>
          <label className="col-2">Nome fantasia<input type="text" {...campo('nome_fantasia')} /></label>
          <label>CNPJ<input type="text" inputMode="numeric" placeholder="00.000.000/0000-00" {...campo('cnpj', mascara.cnpj)} /></label>
          <label>Inscrição estadual<input type="text" {...campo('inscricao_estadual')} /></label>
          <label>Inscrição municipal<input type="text" {...campo('inscricao_municipal')} /></label>
        </fieldset>

        <fieldset>
          <legend>Endereço</legend>
          <label>CEP
            <span className="com-botao">
              <input type="text" inputMode="numeric" placeholder="00000-000" {...campo('cep', mascara.cep)} onBlur={buscarCep} />
              <button type="button" className="sm" onClick={buscarCep} disabled={buscandoCep}>{buscandoCep ? 'Buscando…' : 'Buscar'}</button>
            </span>
          </label>
          <label className="col-2">Logradouro<input type="text" {...campo('logradouro')} /></label>
          <label>Número<input type="text" {...campo('numero')} /></label>
          <label>Complemento<input type="text" {...campo('complemento')} /></label>
          <label>Bairro<input type="text" {...campo('bairro')} /></label>
          <label>Cidade<input type="text" {...campo('cidade')} /></label>
          <label>UF
            <select {...campo('uf')}>
              <option value="">—</option>
              {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
        </fieldset>

        <fieldset>
          <legend>Contato</legend>
          <label>Telefone<input type="tel" placeholder="(00) 00000-0000" {...campo('telefone', mascara.tel)} /></label>
          <label className="col-2">E-mail financeiro (cobranças e notas)<input type="email" {...campo('email_financeiro')} /></label>
        </fieldset>

        <fieldset>
          <legend>Responsável pela conta</legend>
          <label className="col-2">Nome<input type="text" {...campo('responsavel_nome')} /></label>
          <label>CPF<input type="text" inputMode="numeric" placeholder="000.000.000-00" {...campo('responsavel_cpf', mascara.cpf)} /></label>
          <label>Cargo<input type="text" {...campo('responsavel_cargo')} /></label>
          <label className="col-2">E-mail<input type="email" {...campo('responsavel_email')} /></label>
          <label>Telefone<input type="tel" placeholder="(00) 00000-0000" {...campo('responsavel_telefone', mascara.tel)} /></label>
        </fieldset>

        {erro && <p className="erro" role="alert">{erro}</p>}
        {aviso && <p className="ok-msg" role="status">{aviso}</p>}
        <div className="acts"><button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar dados'}</button></div>
      </form>
    </>
  )
}

// Logo da empresa: aparece no canto superior esquerdo do app para todos os usuários da conta
function LogoDaConta({ conta, onMudou }) {
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const atual = urlLogo(conta.logo_path)

  async function enviar(e) {
    const arq = e.target.files?.[0]
    e.target.value = ''
    if (!arq) return
    setErro('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(arq.type)) return setErro('Use uma imagem PNG, JPG ou WEBP.')
    if (arq.size > 1024 * 1024) return setErro('O logo pode ter no máximo 1 MB.')
    setEnviando(true)
    const ext = arq.type === 'image/png' ? 'png' : arq.type === 'image/webp' ? 'webp' : 'jpg'
    const caminho = `${conta.id}/logo-${Date.now()}.${ext}`
    const up = await supabase.storage.from('logos').upload(caminho, arq, { contentType: arq.type, cacheControl: '31536000' })
    if (up.error) { setEnviando(false); return setErro('Falha ao enviar o logo: ' + traduzErro(up.error)) }
    const { error } = await supabase.from('contas').update({ logo_path: caminho }).eq('id', conta.id)
    if (error) { setEnviando(false); return setErro(traduzErro(error)) }
    if (conta.logo_path) await supabase.storage.from('logos').remove([conta.logo_path])
    setEnviando(false)
    onMudou(caminho)
  }

  async function remover() {
    setErro('')
    const { error } = await supabase.from('contas').update({ logo_path: null }).eq('id', conta.id)
    if (error) return setErro(traduzErro(error))
    await supabase.storage.from('logos').remove([conta.logo_path])
    onMudou(null)
  }

  return (
    <section className="card logo-conta">
      <div className="logo-previa">{atual ? <img src={atual} alt="Logo atual da empresa" /> : <span className="mut peq">Sem logo</span>}</div>
      <div>
        <b>Logo da empresa</b>
        <p className="mut peq">Aparece no canto superior esquerdo do app para todos os usuários da sua conta. PNG, JPG ou WEBP de até 1 MB; de preferência horizontal e com fundo transparente.</p>
        <div className="acoes">
          <label className={`botao-arquivo${enviando ? ' desativado' : ''}`}>
            {enviando ? 'Enviando…' : atual ? 'Trocar logo' : 'Enviar logo'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={enviar} disabled={enviando} />
          </label>
          {atual && !enviando && <button type="button" className="sm perigo" onClick={remover}>Remover</button>}
        </div>
        {erro && <p className="erro" role="alert">{erro}</p>}
      </div>
    </section>
  )
}
