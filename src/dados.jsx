import { createContext, useMemo, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'

// Carrega o que todas as telas usam: obrigações (view com situação já calculada),
// obras e vínculos empresa×obra. A RLS do banco já entrega só o que o perfil pode ver.
const DadosCtx = createContext(null)

// O Supabase devolve no máximo 1000 linhas por consulta: busca em páginas.
export async function buscarTudo(consulta, pagina = 1000) {
  const tudo = []
  for (let de = 0; ; de += pagina) {
    const { data, error } = await consulta().range(de, de + pagina - 1)
    if (error) return { data: tudo, error }
    tudo.push(...data)
    if (data.length < pagina) return { data: tudo, error: null }
  }
}

export function DadosProvider({ children }) {
  // obrigacoesTodas inclui as marcadas "Não se aplica"; o resto do app usa só as exigidas
  const [obrigacoesTodas, setTodas] = useState([])
  const obrigacoes = useMemo(() => obrigacoesTodas.filter((i) => i.situacao !== 'na'), [obrigacoesTodas])
  // Documentos enviados pela contratada esperando aprovação
  const aguardando = useMemo(() => obrigacoesTodas.filter((i) => i.analise === 'pendente'), [obrigacoesTodas])
  const [obras, setObras] = useState([])
  const [empresaObras, setEmpresaObras] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [obraSel, setObraSel] = useState('todas')

  const recarregar = useCallback(async () => {
    setErro('')
    const [o, ob, eo] = await Promise.all([
      buscarTudo(() => supabase.from('obrigacoes').select('*').order('tipo_id').order('ref_id')),
      supabase.from('obras').select('id, nome, ativa').order('nome'),
      supabase.from('empresa_obras').select('empresa_id, obra_id'),
    ])
    const falha = o.error || ob.error || eo.error
    if (falha) setErro(falha.message)
    setTodas(o.data ?? [])
    setObras(ob.data ?? [])
    setEmpresaObras(eo.data ?? [])
    setCarregando(false)
  }, [])

  useEffect(() => { recarregar() }, [recarregar])

  const naObra = useCallback(
    (i) =>
      obraSel === 'todas' ||
      i.obra_id === obraSel ||
      (i.alvo === 'empresa' && empresaObras.some((v) => v.empresa_id === i.empresa_id && v.obra_id === obraSel)),
    [obraSel, empresaObras],
  )

  const nomeObra = useCallback(
    (i) => {
      if (i.obra_id) return obras.find((o) => o.id === i.obra_id)?.nome ?? '—'
      if (i.alvo === 'empresa') return 'Várias'
      return '—'
    },
    [obras],
  )

  return (
    <DadosCtx.Provider value={{ obrigacoes, obrigacoesTodas, aguardando, obras, empresaObras, carregando, erro, recarregar, obraSel, setObraSel, naObra, nomeObra }}>
      {children}
    </DadosCtx.Provider>
  )
}

export const useDados = () => useContext(DadosCtx)
