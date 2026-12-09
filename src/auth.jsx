import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'

const AuthCtx = createContext(null)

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
        .select('id, email, nome, papel, empresa_id, conta_id, ativo, painel, empresas(nome), contas(razao_social, nome_fantasia, situacao, teste_ate, plano, logo_path)')
        .eq('id', id)
        .maybeSingle(),
      supabase.rpc('eh_dono_plataforma'),
    ])
    setPerfil(data ? { ...data, dono: dono === true } : { id, ativo: false })
    setCarregandoPerfil(false)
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
