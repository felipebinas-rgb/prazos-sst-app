import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'
import FormEmpresa, { cadastroIncompleto } from './FormEmpresa'

// Usuário de contratada com o cadastro da empresa incompleto: pede para completar antes de usar o app.
export default function CompletarEmpresa() {
  const { perfil, sair } = useAuth()
  const [empresa, setEmpresa] = useState(null)
  const [aberto, setAberto] = useState(false)

  useEffect(() => {
    if (perfil?.papel !== 'terceirizada' || !perfil.empresa_id) return
    supabase.from('empresas').select('*').eq('id', perfil.empresa_id).maybeSingle().then(({ data }) => {
      if (data) { setEmpresa(data); setAberto(cadastroIncompleto(data)) }
    })
  }, [perfil?.papel, perfil?.empresa_id])

  if (!empresa) return null
  return <FormEmpresa aberto={aberto} empresa={empresa} modo="contratada" obrigatorio onSair={sair}
    onFechar={() => setAberto(false)} onSalvo={() => setAberto(false)} />
}
