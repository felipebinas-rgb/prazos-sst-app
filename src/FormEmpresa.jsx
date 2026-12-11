import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { Dialogo } from './componentes'
import { UFS, cnpjValido, digitos, mascara, traduzErro } from './lib'

// Cadastro da contratada: nome, CNPJ, telefone, e-mail, endereço e responsável (só o complemento é opcional).
// modo 'admin': cria ou edita. modo 'contratada': o usuário da contratada atualiza a própria empresa (nome e CNPJ travados).
const CAMPOS = ['nome', 'cnpj', 'telefone', 'email', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'responsavel']
const OBRIGATORIOS = CAMPOS.filter((c) => c !== 'complemento')
const ROTULO = { nome: 'nome', cnpj: 'CNPJ', telefone: 'telefone', email: 'e-mail', cep: 'CEP', logradouro: 'rua', numero: 'número', bairro: 'bairro', cidade: 'cidade', uf: 'UF', responsavel: 'responsável' }

export const cadastroIncompleto = (e) => !e.propria && OBRIGATORIOS.some((c) => !String(e[c] ?? '').trim())

const vazio = Object.fromEntries(CAMPOS.map((c) => [c, '']))

// Janela fixa (sem fechar por Esc ou clique fora), usada quando completar os dados é obrigatório
function Obrigatoria({ aberto, titulo, children }) {
  if (!aberto) return null
  return (
    <div className="fundo-dialogo aceite" role="dialog" aria-modal="true" aria-labelledby="titulo-empresa">
      <div className="dialogo"><h2 id="titulo-empresa">{titulo}</h2>{children}</div>
    </div>
  )
}

export default function FormEmpresa({ aberto, empresa, modo = 'admin', onFechar, onSalvo, obrigatorio = false, onSair, onAdiar, aviso }) {
  const [f, setF] = useState(vazio)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [buscandoCep, setBuscandoCep] = useState(false)
  const travado = modo === 'contratada'
  // Na contratada, o CNPJ só fica travado se já estiver preenchido (se vazio, ela mesma preenche)
  const cnpjTravado = travado && digitos(empresa?.cnpj).length > 0
  const Moldura = obrigatorio ? Obrigatoria : Dialogo

  useEffect(() => {
    if (!aberto) return
    setErro('')
    setF(empresa ? Object.fromEntries(CAMPOS.map((c) => [c, empresa[c] ?? ''])) : vazio)
  }, [aberto, empresa])

  const campo = (k, fmt) => ({
    value: f[k] ?? '',
    onChange: (e) => setF((x) => ({ ...x, [k]: fmt ? fmt(e.target.value) : e.target.value })),
  })

  async function buscarCep() {
    const cep = digitos(f.cep)
    if (cep.length !== 8) return
    setBuscandoCep(true)
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`).then((x) => x.json())
      if (r.erro) setErro('CEP não encontrado. Preencha o endereço manualmente.')
      else {
        setErro('')
        setF((x) => ({ ...x, logradouro: r.logradouro || x.logradouro, bairro: r.bairro || x.bairro, cidade: r.localidade || x.cidade, uf: r.uf || x.uf, complemento: x.complemento || r.complemento || '' }))
      }
    } catch { setErro('Não foi possível consultar o CEP agora. Preencha o endereço manualmente.') }
    setBuscandoCep(false)
  }

  async function salvar(e) {
    e.preventDefault()
    const v = Object.fromEntries(CAMPOS.map((c) => [c, String(f[c] ?? '').trim()]))
    const falta = OBRIGATORIOS.filter((c) => !v[c] && !(travado && c === 'nome'))
    if (falta.length) return setErro(`Falta preencher: ${falta.map((c) => ROTULO[c]).join(', ')}.`)
    if (!cnpjTravado && !cnpjValido(v.cnpj)) return setErro('CNPJ inválido. Confira os números.')
    if (digitos(v.telefone).length < 10) return setErro('Informe o telefone com DDD.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return setErro('E-mail inválido.')
    if (digitos(v.cep).length !== 8) return setErro('CEP inválido.')
    const dados = { ...v, complemento: v.complemento || null, email: v.email.toLowerCase(), uf: v.uf.toUpperCase() }
    if (travado) delete dados.nome
    if (cnpjTravado) delete dados.cnpj
    setSalvando(true); setErro('')
    const { error } = empresa
      ? await supabase.from('empresas').update(dados).eq('id', empresa.id)
      : await supabase.from('empresas').insert(dados)
    setSalvando(false)
    if (error) return setErro(/empresas_cnpj_por_conta|duplicate/i.test(error.message) ? 'Já existe uma contratada com este CNPJ.' : traduzErro(error))
    onSalvo?.(); onFechar()
  }

  return (
    <Moldura aberto={aberto} onFechar={onFechar} titulo={obrigatorio ? 'Complete os dados da sua empresa para continuar' : travado ? 'Dados da minha empresa' : empresa ? 'Editar contratada' : 'Nova contratada'}>
      {obrigatorio && <p className="mut">A construtora precisa destes dados para o cadastro da sua empresa. Leva uns 2 minutos e só é pedido uma vez.</p>}
      {obrigatorio && aviso && <p className={onAdiar ? 'crit peq' : 'erro'}>{aviso}</p>}
      <form className="form form-empresa" onSubmit={salvar}>
        <fieldset><legend>Empresa</legend>
          <label>Nome da empresa<input type="text" required readOnly={travado} {...campo('nome')} /></label>
          <label>CNPJ<input type="text" inputMode="numeric" required readOnly={cnpjTravado} placeholder="00.000.000/0000-00" {...campo('cnpj', mascara.cnpj)} /></label>
          {travado && <p className="mut peq">{cnpjTravado ? 'Nome e CNPJ só a construtora altera.' : 'O nome só a construtora altera. Informe o CNPJ da sua empresa: depois de salvo, só a construtora muda.'}</p>}
        </fieldset>
        <fieldset><legend>Contato</legend>
          <label>Telefone<input type="tel" required placeholder="(00) 00000-0000" {...campo('telefone', mascara.tel)} /></label>
          <label>E-mail<input type="email" required placeholder="contato@empresa.com.br" {...campo('email')} /></label>
          <label>Responsável<input type="text" required placeholder="Nome de quem responde pela empresa" {...campo('responsavel')} /></label>
        </fieldset>
        <fieldset><legend>Endereço</legend>
          <label>CEP
            <span className="linha-cep">
              <input type="text" inputMode="numeric" required placeholder="00000-000" {...campo('cep', mascara.cep)} onBlur={buscarCep} />
              <button type="button" className="sm" onClick={buscarCep} disabled={buscandoCep}>{buscandoCep ? 'Buscando…' : 'Buscar'}</button>
            </span>
          </label>
          <label>Rua<input type="text" required {...campo('logradouro')} /></label>
          <div className="duas">
            <label>Número<input type="text" required {...campo('numero')} /></label>
            <label>Complemento (opcional)<input type="text" {...campo('complemento')} /></label>
          </div>
          <label>Bairro<input type="text" required {...campo('bairro')} /></label>
          <div className="duas">
            <label>Cidade<input type="text" required {...campo('cidade')} /></label>
            <label>UF<select required {...campo('uf')}><option value="">—</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select></label>
          </div>
        </fieldset>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acts">
          {obrigatorio ? (onAdiar ? <button type="button" onClick={onAdiar}>Completar depois</button> : <button type="button" onClick={onSair}>Sair</button>)
            : <button type="button" onClick={onFechar}>Cancelar</button>}
          <button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : obrigatorio ? 'Salvar e continuar' : 'Salvar'}</button>
        </div>
      </form>
    </Moldura>
  )
}
