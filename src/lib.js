export const SITUACAO = {
  venc: 'Vencido',
  crit: 'Vence em até 30 dias',
  aten: 'Vence em até 90 dias',
  ok: 'Vigente',
  pend: 'Sem registro',
}
export const ORDEM = { venc: 0, pend: 1, crit: 2, aten: 3, ok: 4 }
export const ALVO = { colaborador: 'Colaborador', obra: 'Obra', equipamento: 'Equipamento', empresa: 'Contratada' }
export const PAPEL = { admin: 'Administrador', tecnico: 'Técnico de segurança', terceirizada: 'Contratada' }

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
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Sem conexão com o servidor. Verifique a internet.'
  return msg || 'Algo deu errado.'
}
