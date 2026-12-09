import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { Dialogo } from './componentes'
import { traduzErro } from './lib'

// Popup de exclusão de obra ou empresa.
// Lista o que está ligado ao item e deixa escolher para onde cada um vai
// antes de excluir. alvo = { tipo: 'obra' | 'empresa', item: { id, nome } }
export default function ExcluirComVinculos({ alvo, obras, empresas, onFechar, onExcluido }) {
  const tipo = alvo?.tipo
  const item = alvo?.item
  const [carregando, setCarregando] = useState(true)
  const [colabs, setColabs] = useState([])
  const [equips, setEquips] = useState([])
  const [usuarios, setUsuarios] = useState([])
  const [docsEmpresa, setDocsEmpresa] = useState(0)
  const [destino, setDestino] = useState({}) // chave `c:id`, `q:id`, `u:id` -> valor escolhido
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!alvo) return
    let vivo = true
    setCarregando(true); setErro(''); setDestino({})
    ;(async () => {
      let r
      if (tipo === 'obra') {
        r = await Promise.all([
          supabase.from('colaboradores').select('id, nome, ativo, empresa_id').eq('obra_id', item.id).order('nome'),
          supabase.from('equipamentos').select('id, nome, ativo').eq('obra_id', item.id).order('nome'),
        ])
      } else {
        r = await Promise.all([
          supabase.from('colaboradores').select('id, nome, ativo, obra_id').eq('empresa_id', item.id).order('nome'),
          supabase.from('profiles').select('id, nome, email, ativo').eq('empresa_id', item.id).order('nome'),
          supabase.from('registros').select('id', { count: 'exact', head: true }).eq('alvo', 'empresa').eq('ref_id', item.id),
        ])
      }
      if (!vivo) return
      const falha = r.find((x) => x.error)
      if (falha) setErro(traduzErro(falha.error))
      setColabs(r[0].data ?? [])
      if (tipo === 'obra') { setEquips(r[1].data ?? []); setUsuarios([]); setDocsEmpresa(0) }
      else { setEquips([]); setUsuarios(r[1].data ?? []); setDocsEmpresa(r[2].count ?? 0) }
      setCarregando(false)
    })()
    return () => { vivo = false }
  }, [alvo]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!alvo) return <Dialogo aberto={false} onFechar={onFechar} titulo="" />

  // Opções de destino
  const outrasObras = obras.filter((o) => o.ativa && o.id !== item.id)
  const outrasEmpresas = empresas.filter((e) => e.ativa && e.id !== item.id)
  const outrasContratadas = outrasEmpresas.filter((e) => !e.propria)

  // Quem precisa de uma escolha: só os colaboradores e equipamentos ativos
  // (desligados/baixados ficam sem obra ou sem empresa) e os usuários.
  const linhas = [
    ...colabs.map((c) => ({ chave: `c:${c.id}`, ...c, grupo: 'colab', precisa: c.ativo })),
    ...equips.map((q) => ({ chave: `q:${q.id}`, ...q, grupo: 'equip', precisa: q.ativo })),
    ...usuarios.map((u) => ({ chave: `u:${u.id}`, ...u, nome: u.nome || u.email, grupo: 'usuario', precisa: true })),
  ]
  const pendentes = linhas.filter((l) => l.precisa && !destino[l.chave])
  const escolher = (chave, valor) => setDestino((d) => ({ ...d, [chave]: valor }))
  const aplicarTodos = (grupo, valor) => setDestino((d) => {
    const novo = { ...d }
    linhas.filter((l) => l.grupo === grupo && l.precisa).forEach((l) => { novo[l.chave] = valor })
    return novo
  })

  function opcoes(l) {
    if (tipo === 'obra' && l.grupo === 'colab') return [
      ...outrasObras.map((o) => [o.id, `Mover para ${o.nome}`]), ['sem', 'Deixar sem obra'], ['desligar', 'Desligar'],
    ]
    if (tipo === 'obra' && l.grupo === 'equip') return [
      ...outrasObras.map((o) => [o.id, `Mover para ${o.nome}`]), ['sem', 'Deixar sem obra'], ['baixar', 'Baixar'],
    ]
    if (l.grupo === 'colab') return [...outrasEmpresas.map((e) => [e.id, `Mover para ${e.nome}`]), ['sem', 'Deixar sem empresa']]
    return [...outrasContratadas.map((e) => [e.id, `Mover para ${e.nome}`]), ['desativar', 'Desativar o acesso']]
  }

  async function confirmar() {
    if (pendentes.length) return setErro('Escolha o destino de todos os itens marcados antes de excluir.')
    setErro(''); setSalvando(true)
    try {
      for (const l of linhas) {
        const v = destino[l.chave]
        let res
        if (tipo === 'obra' && l.grupo === 'colab') {
          const mud = v === 'desligar' ? { obra_id: null, ativo: false } : { obra_id: v && v !== 'sem' ? v : null }
          res = await supabase.from('colaboradores').update(mud).eq('id', l.id)
        } else if (tipo === 'obra' && l.grupo === 'equip') {
          const mud = v === 'baixar' ? { obra_id: null, ativo: false } : { obra_id: v && v !== 'sem' ? v : null }
          res = await supabase.from('equipamentos').update(mud).eq('id', l.id)
        } else if (l.grupo === 'colab') {
          const nova = !v || v === 'sem' ? null : v
          res = await supabase.from('colaboradores').update({ empresa_id: nova }).eq('id', l.id)
          // Os documentos do colaborador acompanham a empresa dele (o gatilho recalcula)
          if (!res.error) res = await supabase.from('registros').update({ empresa_id: nova }).eq('alvo', 'colaborador').eq('ref_id', l.id)
        } else if (l.grupo === 'usuario') {
          const mud = v === 'desativar' ? { empresa_id: null, ativo: false } : { empresa_id: v }
          res = await supabase.from('profiles').update(mud).eq('id', l.id)
        }
        if (res?.error) throw res.error
      }
      if (tipo === 'empresa' && docsEmpresa) {
        const { error } = await supabase.from('registros').delete().eq('alvo', 'empresa').eq('ref_id', item.id)
        if (error) throw error
      }
      const { error } = await supabase.from(tipo === 'obra' ? 'obras' : 'empresas').delete().eq('id', item.id)
      if (error) throw error
      onExcluido(`${tipo === 'obra' ? 'Obra' : 'Empresa'} "${item.nome}" excluída.`)
      onFechar()
    } catch (e) {
      setErro(e.code === '23503'
        ? 'Ainda há itens ligados que não puderam ser movidos. As mudanças feitas até aqui foram salvas; abra o Excluir de novo para ver o que falta.'
        : traduzErro(e))
    } finally {
      setSalvando(false)
    }
  }

  const desligados = linhas.filter((l) => !l.precisa).length
  const grupos = [
    ['colab', tipo === 'obra' ? 'Colaboradores alocados' : 'Colaboradores da empresa'],
    ['equip', 'Equipamentos'],
    ['usuario', 'Usuários com acesso por esta empresa'],
  ]

  return (
    <Dialogo aberto onFechar={onFechar} titulo={`Excluir ${tipo === 'obra' ? 'a obra' : 'a empresa'} "${item.nome}"`}>
      {carregando ? <p className="mut">Verificando o que está ligado…</p> : (
        <div className="form">
          {linhas.filter((l) => l.precisa).length === 0 && desligados === 0 && docsEmpresa === 0 && <p>Nada está ligado a {tipo === 'obra' ? 'esta obra' : 'esta empresa'}.</p>}

          {grupos.map(([g, titulo]) => {
            const lista = linhas.filter((l) => l.grupo === g && l.precisa)
            if (!lista.length) return null
            const comuns = opcoes(lista[0])
            return (
              <section key={g} className="vinculos">
                <div className="vinculos-topo">
                  <b>{titulo} ({lista.length})</b>
                  {lista.length > 1 && (
                    <select aria-label={`Aplicar a todos: ${titulo}`} value="" onChange={(e) => e.target.value && aplicarTodos(g, e.target.value)}>
                      <option value="">Aplicar a todos…</option>
                      {comuns.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  )}
                </div>
                {lista.map((l) => (
                  <label key={l.chave} className="vinculo">
                    <span>{l.nome}{!l.ativo && <span className="mut peq"> · {g === 'equip' ? 'baixado' : g === 'usuario' ? 'inativo' : 'desligado'}</span>}</span>
                    <select value={destino[l.chave] ?? ''} onChange={(e) => escolher(l.chave, e.target.value)}
                      className={destino[l.chave] ? '' : 'falta'}>
                      <option value="">Escolha…</option>
                      {opcoes(l).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </label>
                ))}
              </section>
            )
          })}

          {desligados > 0 && tipo === 'obra' && <p className="mut peq">{desligados} {desligados === 1 ? 'item desligado/baixado vai ficar' : 'itens desligados/baixados vão ficar'} sem obra; o histórico continua.</p>}
          {desligados > 0 && tipo === 'empresa' && <p className="mut peq">{desligados} {desligados === 1 ? 'colaborador desligado vai ficar' : 'colaboradores desligados vão ficar'} sem empresa; o histórico continua.</p>}
          {docsEmpresa > 0 && <p className="erro">{docsEmpresa} {docsEmpresa === 1 ? 'documento da própria empresa será apagado' : 'documentos da própria empresa serão apagados'} junto com ela.</p>}
          {tipo === 'empresa' && colabs.some((c) => c.ativo) && <p className="mut peq">Os documentos dos colaboradores acompanham a escolha: vão para a nova empresa ou ficam sem empresa.</p>}

          {erro && <p className="erro" role="alert">{erro}</p>}
          <p className="mut peq">A exclusão não pode ser desfeita. Para só tirar das listas e manter o histórico, use "{tipo === 'obra' ? 'Encerrar' : 'Inativar'}".</p>
          <div className="acts">
            <button type="button" onClick={onFechar}>Cancelar</button>
            <button className="pri perigo-pri" disabled={salvando || pendentes.length > 0} onClick={confirmar}>
              {salvando ? 'Excluindo…' : pendentes.length ? `Falta escolher ${pendentes.length}` : linhas.some((l) => l.precisa) ? 'Mover e excluir' : 'Excluir'}
            </button>
          </div>
        </div>
      )}
    </Dialogo>
  )
}
