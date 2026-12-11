export const SITUACAO = {
  venc: 'Vencido',
  crit: 'Vence em até 30 dias',
  aten: 'Vence em até 90 dias',
  ok: 'Vigente',
  pend: 'Sem registro',
  na: 'Não se aplica',
}
export const ORDEM = { venc: 0, pend: 1, crit: 2, aten: 3, ok: 4, na: 5 }
export const ALVO = { colaborador: 'Colaborador', obra: 'Obra', equipamento: 'Equipamento', empresa: 'Contratada' }
export const PAPEL = { admin: 'Administrador', tecnico: 'Técnico de segurança', operador: 'Operador de documentos', terceirizada: 'Contratada' }

export function hojeISO() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

export function somarMeses(iso, meses) {
  const [a, m, d] = iso.split('-').map(Number)
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1))
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate()
  alvo.setUTCDate(Math.min(d, ultimoDia))
  return alvo.toISOString().slice(0, 10)
}

export const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')
export const diaMes = (iso) => iso.split('-').reverse().slice(0, 2).join('/')

export function quando(d) {
  if (d == null) return ''
  if (d < 0) return `há ${-d} dia${d === -1 ? '' : 's'}`
  if (d === 0) return 'hoje'
  return `em ${d} dia${d === 1 ? '' : 's'}`
}

export const mesesTxt = (m) => `${m} ${m === 1 ? 'mês' : 'meses'}`

export function traduzErro(e) {
  const msg = e?.message || String(e || '')
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.'
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.'
  if (/Password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (/row-level security/i.test(msg)) return 'Seu perfil não tem permissão para essa ação.'
  if (/rate limit/i.test(msg)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.'
  if (/captcha/i.test(msg)) return 'A verificação anti-robô falhou ou expirou. Aguarde ela concluir e tente de novo.'
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Sem conexão com o servidor. Verifique a internet.'
  return msg || 'Algo deu errado.'
}

// ---- Dados cadastrais (CNPJ, CPF, CEP, telefone) ----
export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']

export const digitos = (s) => (s || '').replace(/\D/g, '')

// Máscaras simples (o banco guarda como digitado, já formatado)
export const mascara = {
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
export function cnpjValido(v) {
  const d = digitos(v)
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const calc = (n) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0) % 11
    return s < 2 ? 0 : 11 - s
  }
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13])
}
export function cpfValido(v) {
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


// Situação de acesso da conta: teste vencido, inadimplente ou cancelada bloqueiam o uso
export function bloqueioDaConta(conta) {
  if (!conta) return null
  if (conta.situacao === 'cancelada') return 'cancelada'
  if (conta.situacao === 'inadimplente') return 'inadimplente'
  if (conta.situacao === 'teste' && conta.teste_ate && conta.teste_ate < hojeISO()) return 'teste_vencido'
  return null
}
// Módulos adicionais da assinatura. Em teste grátis válido, todos ficam ligados.
export const MODULOS = { cracha: 'Crachá com QR code', leitura: 'Leitura automática de documentos' }
export function temModulo(conta, modulo) {
  if (!conta) return false
  if (conta.situacao === 'teste') return Boolean(conta.teste_ate && conta.teste_ate >= hojeISO())
  return conta.situacao === 'ativa' && (conta.modulos ?? []).includes(modulo)
}
export function diasRestantes(dataISO) {
  if (!dataISO) return null
  const [a, m, d] = dataISO.split('-').map(Number)
  const fim = new Date(a, m - 1, d)
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  return Math.round((fim - hoje) / 86400000)
}

// Endereço público do logo da conta (bucket 'logos')
export const urlLogo = (caminho) =>
  caminho ? `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/logos/${caminho}` : null

// Foto do colaborador (bucket público 'fotos', endereço aleatório)
export const urlFoto = (caminho) =>
  caminho ? `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/fotos/${caminho}` : null

// Planilha CSV que abre direto no Excel (BOM + ponto e vírgula)
export function baixarCSV(nomeArquivo, linhas) {
  const cel = (v) => { const s = String(v ?? ''); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const csv = '﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nomeArquivo })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
