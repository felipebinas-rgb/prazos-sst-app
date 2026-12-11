import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'
import FormEmpresa, { cadastroIncompleto } from './FormEmpresa'

// Usuário de contratada com o cadastro da empresa incompleto: pede para completar.
// Pode adiar nos 3 primeiros acessos (logins, contados pelo registro de acessos); do 4º em diante é obrigatório.
// Depois de adiar, a janela só volta no próximo acesso.
const ACESSOS_PARA_ADIAR = 3
const CHAVE = 'empresa-adiada'

export default function CompletarEmpresa() {
  const { perfil, sair } = useAuth()
  const [empresa, setEmpresa] = useState(null)
  const [aberto, setAberto] = useState(false)
  const [acesso, setAcesso] = useState(1) // número deste acesso

  useEffect(() => {
    if (perfil?.papel !== 'terceirizada' || !perfil.empresa_id) return
    let vivo = true
    Promise.all([
      supabase.from('empresas').select('*').eq('id', perfil.empresa_id).maybeSingle(),
      supabase.from('acessos').select('id', { count: 'exact', head: true }).eq('usuario_id', perfil.id),
    ]).then(([e, a]) => {
      if (!vivo || !e.data) return
      // O registro deste acesso pode ainda não ter sido gravado: nesse caso, soma 1
      const n = (a.count ?? 0) + (sessionStorage.getItem('acesso-registrado') ? 0 : 1)
      setAcesso(Math.max(n, 1))
      setEmpresa(e.data)
      const adiado = sessionStorage.getItem(CHAVE) === 'sim' && n <= ACESSOS_PARA_ADIAR
      setAberto(cadastroIncompleto(e.data) && !adiado)
    })
    return () => { vivo = false }
  }, [perfil?.papel, perfil?.empresa_id, perfil?.id])

  if (!empresa) return null
  const podeAdiar = acesso <= ACESSOS_PARA_ADIAR
  const aviso = podeAdiar
    ? `Acesso ${acesso} de ${ACESSOS_PARA_ADIAR} sem o cadastro completo. ${acesso < ACESSOS_PARA_ADIAR ? `Você ainda pode deixar para depois por mais ${ACESSOS_PARA_ADIAR - acesso} ${ACESSOS_PARA_ADIAR - acesso === 1 ? 'acesso' : 'acessos'}.` : 'No próximo acesso, completar o cadastro será obrigatório.'}`
    : 'O prazo para completar o cadastro terminou. Preencha os dados para continuar usando o DocUpdate.'

  return <FormEmpresa aberto={aberto} empresa={empresa} modo="contratada" obrigatorio aviso={aviso} onSair={sair}
    onAdiar={podeAdiar ? () => { sessionStorage.setItem(CHAVE, 'sim'); setAberto(false) } : null}
    onFechar={() => setAberto(false)} onSalvo={() => setAberto(false)} />
}
