import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { useDados } from '../dados'
import { traduzErro } from '../lib'

export default function Cadastros() {
  const { perfil } = useAuth()
  const { recarregar: recarregarDados } = useDados()
  const admin = perfil.papel === 'admin'
  const [obras, setObras] = useState([])
  const [empresas, setEmpresas] = useState([])
  const [vinculos, setVinculos] = useState([])
  const [equips, setEquips] = useState([])
  const [equipTipos, setEquipTipos] = useState([])
  const [tiposEquip, setTiposEquip] = useState([])
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const r = await Promise.all([
      supabase.from('obras').select('*').order('nome'),
      supabase.from('empresas').select('*').order('nome'),
      supabase.from('empresa_obras').select('*'),
      supabase.from('equipamentos').select('*').order('nome'),
      supabase.from('equipamento_tipos').select('*'),
      supabase.from('tipos_documento').select('id, nome').eq('alvo', 'equipamento').order('nome'),
    ])
    const falha = r.find((x) => x.error)
    if (falha) setErro(traduzErro(falha.error))
    setObras(r[0].data ?? []); setEmpresas(r[1].data ?? []); setVinculos(r[2].data ?? [])
    setEquips(r[3].data ?? []); setEquipTipos(r[4].data ?? []); setTiposEquip(r[5].data ?? [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function executar(promessa) {
    setErro('')
    const { error } = await promessa
    if (error) setErro(traduzErro(error))
    await carregar()
    recarregarDados()
    return !error
  }


  // Exclui só se nada depender do item; senão explica o que fazer
  async function excluir(pergunta, consulta, dica) {
    if (!window.confirm(`${pergunta}\n\nIsso não pode ser desfeito.`)) return
    setErro('')
    const { error } = await consulta()
    if (error) setErro(error.code === '23503' ? `Não foi possível excluir: ${dica}` : traduzErro(error))
    await carregar()
    recarregarDados()
  }

  // Obra: só exclui se nenhum colaborador ou equipamento ativo estiver ligado a ela.
  // Os já desligados/baixados ficam sem obra; o histórico deles continua.
  async function excluirObra(o) {
    setErro('')
    const [c, q] = await Promise.all([
      supabase.from('colaboradores').select('id, nome, ativo').eq('obra_id', o.id).order('nome'),
      supabase.from('equipamentos').select('id, nome, ativo').eq('obra_id', o.id).order('nome'),
    ])
    if (c.error || q.error) return setErro(traduzErro(c.error || q.error))
    const colabAtivos = c.data.filter((x) => x.ativo)
    const equipAtivos = q.data.filter((x) => x.ativo)
    if (colabAtivos.length || equipAtivos.length) {
      const partes = []
      if (colabAtivos.length) partes.push(`${colabAtivos.length === 1 ? 'colaborador' : 'colaboradores'}: ${colabAtivos.map((x) => x.nome).join(', ')} (desligue em Equipe)`)
      if (equipAtivos.length) partes.push(`${equipAtivos.length === 1 ? 'equipamento' : 'equipamentos'}: ${equipAtivos.map((x) => x.nome).join(', ')} (clique em Baixar, aqui embaixo)`)
      return setErro(`Não é possível excluir a obra "${o.nome}" porque ainda há itens ativos ligados a ela. ${partes.join('; ')}. Depois tente de novo, ou use "Encerrar" para manter a obra no histórico.`)
    }
    const soltos = c.data.length + q.data.length
    const aviso = soltos ? `\n\n${soltos} ${soltos === 1 ? 'item desligado/baixado ficará' : 'itens desligados/baixados ficarão'} sem obra (o histórico continua).` : ''
    if (!window.confirm(`Excluir a obra "${o.nome}"?${aviso}\n\nIsso não pode ser desfeito.`)) return
    if (c.data.length) {
      const { error } = await supabase.from('colaboradores').update({ obra_id: null }).eq('obra_id', o.id)
      if (error) return setErro(traduzErro(error))
    }
    if (q.data.length) {
      const { error } = await supabase.from('equipamentos').update({ obra_id: null }).eq('obra_id', o.id)
      if (error) return setErro(traduzErro(error))
    }
    const { error } = await supabase.from('obras').delete().eq('id', o.id)
    if (error) setErro(error.code === '23503' ? `Não foi possível excluir a obra "${o.nome}": ainda há itens ligados a ela.` : traduzErro(error))
    await carregar()
    recarregarDados()
  }

  const temVinculo = (e, o) => vinculos.some((v) => v.empresa_id === e && v.obra_id === o)
  const alternarVinculo = (e, o) =>
    executar(temVinculo(e, o)
      ? supabase.from('empresa_obras').delete().eq('empresa_id', e).eq('obra_id', o)
      : supabase.from('empresa_obras').insert({ empresa_id: e, obra_id: o }))
  const temTipo = (eq, t) => equipTipos.some((v) => v.equipamento_id === eq && v.tipo_id === t)
  const alternarTipo = (eq, t) =>
    executar(temTipo(eq, t)
      ? supabase.from('equipamento_tipos').delete().eq('equipamento_id', eq).eq('tipo_id', t)
      : supabase.from('equipamento_tipos').insert({ equipamento_id: eq, tipo_id: t }))

  return (
    <>
      <h2>Cadastros</h2>
      <p className="sub">{admin ? 'Obras, empresas contratadas e equipamentos.' : 'Equipamentos das obras. Obras e empresas são cadastradas pelo administrador.'}</p>
      {erro && <p className="erro" role="alert">{erro}</p>}

      {admin && (
        <section className="secao">
          <h3>Obras</h3>
          <Adicionar rotulo="Nome da obra" onAdicionar={(nome) => executar(supabase.from('obras').insert({ nome }))} />
          <table className="stack">
            <thead><tr><th>Obra</th><th>Situação</th><th></th></tr></thead>
            <tbody>
              {obras.map((o) => (
                <tr key={o.id} className={o.ativa ? '' : 'desligado'}>
                  <td data-l="Obra"><b>{o.nome}</b></td>
                  <td data-l="Situação">{o.ativa ? 'Em andamento' : 'Encerrada'}</td>
                  <td data-l="">
                    <div className="acoes">
                      <button className="sm" onClick={() => executar(supabase.from('obras').update({ ativa: !o.ativa }).eq('id', o.id))}>{o.ativa ? 'Encerrar' : 'Reabrir'}</button>
                      <button className="sm perigo" onClick={() => excluirObra(o)}>Excluir</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {admin && (
        <section className="secao">
          <h3>Empresas</h3>
          <Adicionar rotulo="Nome da contratada" extra="CNPJ (opcional)" onAdicionar={(nome, cnpj) => executar(supabase.from('empresas').insert({ nome, cnpj: cnpj || null }))} />
          <p className="mut peq">Marque as obras em que cada contratada atua: os usuários dela só enxergam essas obras.</p>
          <div className="scroll">
            <table>
              <thead><tr><th>Empresa</th>{obras.filter((o) => o.ativa).map((o) => <th key={o.id} className="c">{o.nome}</th>)}<th></th></tr></thead>
              <tbody>
                {empresas.map((e) => (
                  <tr key={e.id} className={e.ativa ? '' : 'desligado'}>
                    <td><b>{e.nome}</b>{e.propria && <span className="mut peq"> · própria</span>}{e.cnpj && <><br /><span className="mut peq">{e.cnpj}</span></>}</td>
                    {obras.filter((o) => o.ativa).map((o) => (
                      <td key={o.id} className="c">
                        <input type="checkbox" aria-label={`${e.nome} atua em ${o.nome}`} checked={e.propria || temVinculo(e.id, o.id)} disabled={e.propria} onChange={() => alternarVinculo(e.id, o.id)} />
                      </td>
                    ))}
                    <td>
                      {!e.propria && (
                        <div className="acoes">
                          <button className="sm" onClick={() => executar(supabase.from('empresas').update({ ativa: !e.ativa }).eq('id', e.id))}>{e.ativa ? 'Inativar' : 'Reativar'}</button>
                          <button className="sm perigo" onClick={() => excluir(`Excluir a empresa "${e.nome}"?`, () => supabase.from('empresas').delete().eq('id', e.id),
                            'ainda há colaboradores, usuários ou documentos registrados desta empresa. Use "Inativar" para manter o histórico.')}>Excluir</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="secao">
        <h3>Equipamentos</h3>
        <NovoEquipamento obras={obras.filter((o) => o.ativa)} onAdicionar={(nome, obra_id) => executar(supabase.from('equipamentos').insert({ nome, obra_id }))} />
        <div className="scroll">
          <table>
            <thead><tr><th>Equipamento</th><th>Obra</th>{tiposEquip.map((t) => <th key={t.id} className="c">{t.nome}</th>)}<th></th></tr></thead>
            <tbody>
              {equips.map((q) => (
                <tr key={q.id} className={q.ativo ? '' : 'desligado'}>
                  <td><b>{q.nome}</b></td>
                  <td>{obras.find((o) => o.id === q.obra_id)?.nome ?? '—'}</td>
                  {tiposEquip.map((t) => (
                    <td key={t.id} className="c"><input type="checkbox" aria-label={`${q.nome}: ${t.nome}`} checked={temTipo(q.id, t.id)} onChange={() => alternarTipo(q.id, t.id)} /></td>
                  ))}
                  <td><button className="sm" onClick={() => executar(supabase.from('equipamentos').update({ ativo: !q.ativo }).eq('id', q.id))}>{q.ativo ? 'Baixar' : 'Reativar'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function Adicionar({ rotulo, extra, onAdicionar }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  return (
    <form className="tools" onSubmit={async (e) => { e.preventDefault(); if (await onAdicionar(a.trim(), b.trim())) { setA(''); setB('') } }}>
      <input type="text" required placeholder={rotulo} aria-label={rotulo} value={a} onChange={(e) => setA(e.target.value)} />
      {extra && <input type="text" placeholder={extra} aria-label={extra} value={b} onChange={(e) => setB(e.target.value)} />}
      <button className="pri">Adicionar</button>
    </form>
  )
}

function NovoEquipamento({ obras, onAdicionar }) {
  const [nome, setNome] = useState('')
  const [obra, setObra] = useState('')
  return (
    <form className="tools" onSubmit={async (e) => { e.preventDefault(); if (await onAdicionar(nome.trim(), obra || obras[0]?.id || null)) setNome('') }}>
      <input type="text" required placeholder="Ex.: Grua torre GT-02" aria-label="Nome do equipamento" value={nome} onChange={(e) => setNome(e.target.value)} />
      <select aria-label="Obra" value={obra} onChange={(e) => setObra(e.target.value)}>
        {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
      </select>
      <button className="pri">Adicionar</button>
    </form>
  )
}
