import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'

const AuthCtx = createContext(null)

// Registro de acessos: uma linha por sessão de login (o banco ignora repetições).
// O sessionStorage só evita chamar de novo a cada recarga da página.
async function registrarAcesso() {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    const sessao = token ? JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id : null
    if (sessao && sessionStorage.getItem('acesso-registrado') === sessao) return
    const { error } = await supabase.rpc('registrar_acesso', { p_navegador: navigator.userAgent })
    if (!error && sessao) sessionStorage.setItem('acesso-registrado', sessao)
  } catch { /* o registro de acesso nunca impede o uso */ }
}

export function AuthProvider({ children }) {
  const [sessao, setSessao] = useState(undefined) // undefined = ainda carregando
  const [perfil, setPerfil] = useState(null)
  const [carregandoPerfil, setCarregandoPerfil] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session ?? null))
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSessao(s ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  const carregarPerfil = useCallback(async (id) => {
    setCarregandoPerfil(true)
    const [{ data }, { data: dono }] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, email, nome, papel, empresa_id, conta_id, ativo, painel, empresas(nome), contas(razao_social, nome_fantasia, situacao, teste_ate, plano, logo_path, modulos)')
        .eq('id', id)
        .maybeSingle(),
      supabase.rpc('eh_dono_plataforma'),
    ])
    setPerfil(data ? { ...data, dono: dono === true } : { id, ativo: false })
    setCarregandoPerfil(false)
    if (data?.conta_id) registrarAcesso()
  }, [])

  const uid = sessao?.user?.id
  useEffect(() => {
    if (uid) carregarPerfil(uid)
    else setPerfil(null)
  }, [uid, carregarPerfil])

  const sair = () => supabase.auth.signOut()

  return (
    <AuthCtx.Provider value={{ sessao, perfil, carregandoPerfil, sair, recarregarPerfil: () => uid && carregarPerfil(uid) }}>
      {children}
    </AuthCtx.Provider>
  )
}

export const useAuth = () => useContext(AuthCtx)
