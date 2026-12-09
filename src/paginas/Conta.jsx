import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { traduzErro } from '../lib'

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']

const CAMPOS = ['razao_social', 'nome_fantasia', 'cnpj', 'inscricao_estadual', 'inscricao_municipal',
  'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'telefone', 'email_financeiro',
  'responsavel_nome', 'responsavel_cpf', 'responsavel_cargo', 'responsavel_email', 'responsavel_telefone']

const SITUACAO_CONTA = {
  teste: 'Período de teste',
  ativa: 'Ativa',
  inadimplente: 'Pagamento pendente',
  cancelada: 'Cancelada',
}

const digitos = (s) => (s || '').replace(/\D/g, '')

// Máscaras simples (o banco guarda como digitado, já formatado)
const mascara = {
  cnpj: (v) => digitos(v).slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'),
  cpf: (v) => digitos(v).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'),
  cep: (v) => digitos(v).slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2'),
  tel: (v) => {
    const d = digitos(v).slice(0, 11)
    if (d.length <= 10) return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2')
    return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2')
  },
}

// Dígitos verificadores
function cnpjValido(v) {
  const d = digitos(v)
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const calc = (n) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0) % 11
    return s < 2 ? 0 : 11 - s
  }
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13])
}
function cpfValido(v) {
  const d = digitos(v)
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const calc = (n) => {
    let s = 0
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i)
    const r = (s * 10) % 11
    return r === 10 ? 0 : r
  }
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10])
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
        </div>
        <span className="mut peq">O pagamento por cartão será liberado em breve nesta página.</span>
      </section>

      <form className="form conta-form" onSubmit={salvar}>
        <fieldset>
          <legend>Empresa</legend>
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
