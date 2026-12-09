import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY

// Guarda o endereço com que o app abriu, antes de o supabase-js limpar o #hash.
// A tela Definir senha usa isso para saber se veio de um link de e-mail.
export const urlInicial = {
  caminho: window.location.pathname,
  hash: window.location.hash,
  busca: window.location.search,
}

export const configurado = Boolean(url && chave)
export const supabase = configurado
  ? createClient(url, chave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null
