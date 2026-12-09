import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { useDados } from '../dados'
import { Dialogo, Pill } from '../componentes'
import { traduzErro } from '../lib'

export default function Equipe() {
  const { perfil } = useAuth()
  const { obrigacoes, obras, obraSel, recarregar } = useDados()
  const navegar = useNavigate()
  const contratada = perfil.papel === 'terceirizada'
  const [colabs, setColabs] = useState([])
  const [funcoes, setFuncoes] = useState([])
  const [empresas, setEmpresas] = useState([])
  const [matriz, setMatriz] = useState([])
  const [tipos, setTipos] = useState([])
  const [mostrarDesligados, setMostrarDesligados] = useState(false)
  const [novo, setNovo] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const [c, f, e, m, t] = await Promise.all([
      supabase.from('colaboradores').select('id, nome, cpf, ativo, funcao_id, empresa_id, obra_id').order('nome'),
      supabase.from('funcoes').select('id, nome').order('nome'),
      supabase.from('empresas').select('id, nome, propria').eq('ativa', true).order('nome'),
      supabase.from('matriz').select('funcao_id, tipo_id'),
      supabase.from('tipos_documento').select('id, nome'),
    ])
    const falha = c.error || f.error || e.error || m.error || t.error
    if (falha) setErro(traduzErro(falha))
    setColabs(c.data ?? []); setFuncoes(f.data ?? []); setEmpresas(e.data ?? []); setMatriz(m.data ?? []); setTipos(t.data ?? [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const nome = (lista, id) => lista.find((x) => x.id === id)?.nome ?? '—'
  const visiveis = useMemo(
    () => colabs.filter((c) => (mostrarDesligados || c.ativo) && (obraSel === 'todas' || c.obra_id === obraSel)),
    [colabs, mostrarDesligados, obraSel],
  )

  async function alternarAtivo(c) {
    const { error } = await supabase.from('colaboradores').update({ ativo: !c.ativo }).eq('id', c.id)
    if (error) return setErro(traduzErro(error))
    await carregar(); recarregar()
  }

  return (
    <>
      <h2>{contratada ? 'Meus colaboradores' : 'Equipe e terceiros'}</h2>
      <p className="sub">Ao cadastrar alguém numa função, o app gera os ASOs e treinamentos exigidos pela matriz.</p>
      <div className="tools">
        <button className="pri" onClick={() => setNovo(true)}>Novo colaborador</button>
        <label className="check"><input type="checkbox" checked={mostrarDesligados} onChange={(e) => setMostrarDesligados(e.target.checked)} /> Mostrar desligados</label>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}

      {visiveis.length === 0 ? (
        <p className="vazio card">Nenhum colaborador cadastrado{obraSel !== 'todas' ? ' nesta obra' : ''}.</p>
      ) : (
        <table className="stack">
          <thead><tr><th>Nome</th><th>Função</th><th>Empresa</th><th>Obra</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {visiveis.map((c) => {
              const x = obrigacoes.filter((i) => i.alvo === 'colaborador' && i.ref_id === c.id)
              const n = (k) => x.filter((i) => i.situacao === k).length
              const chips = [['venc', 'vencido(s)'], ['crit', '≤30 dias'], ['pend', 'sem registro']].filter(([k]) => n(k))
              return (
                <tr key={c.id} className={c.ativo ? '' : 'desligado'}>
                  <td data-l="Nome"><b>{c.nome}</b></td>
                  <td data-l="Função">{nome(funcoes, c.funcao_id)}</td>
                  <td data-l="Empresa">{nome(empresas, c.empresa_id)}</td>
                  <td data-l="Obra">{nome(obras, c.obra_id)}</td>
                  <td data-l="Situação" className="chips">
                    {!c.ativo ? <span className="mut">Desligado</span>
                      : chips.length ? chips.map(([k, t]) => <Pill key={k} s={k}>{n(k)} {t}</Pill>) : <Pill s="ok" />}
                  </td>
                  <td data-l="">
                    <div className="acoes">
                      <button className="sm" onClick={() => navegar(`/documentos?alvo=colaborador&q=${encodeURIComponent(c.nome)}`)}>Documentos</button>
                      <button className="sm" onClick={() => alternarAtivo(c)}>{c.ativo ? 'Desligar' : 'Reativar'}</button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <NovoColaborador
        aberto={novo}
        onFechar={() => setNovo(false)}
        onSalvo={async () => { await carregar(); recarregar() }}
        funcoes={funcoes}
        empresas={contratada ? empresas.filter((e) => e.id === perfil.empresa_id) : empresas}
        obras={obras}
        obraSel={obraSel}
        matriz={matriz}
        tipos={tipos}
      />
    </>
  )
}

function NovoColaborador({ aberto, onFechar, onSalvo, funcoes, empresas, obras, obraSel, matriz, tipos }) {
  const [form, setForm] = useState({ nome: '', cpf: '', funcao_id: '', empresa_id: '', obra_id: '' })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (aberto) {
      setForm({ nome: '', cpf: '', funcao_id: funcoes[0]?.id ?? '', empresa_id: empresas[0]?.id ?? '', obra_id: obraSel !== 'todas' ? obraSel : obras[0]?.id ?? '' })
      setErro('')
    }
  }, [aberto]) // eslint-disable-line react-hooks/exhaustive-deps

  const campo = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) })
  const geraveis = matriz.filter((m) => m.funcao_id === form.funcao_id).map((m) => tipos.find((t) => t.id === m.tipo_id)?.nome).filter(Boolean)

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    const { error } = await supabase.from('colaboradores').insert({
      nome: form.nome.trim(), cpf: form.cpf.trim() || null, funcao_id: form.funcao_id, empresa_id: form.empresa_id, obra_id: form.obra_id || null,
    })
    setSalvando(false)
    if (error) return setErro(traduzErro(error))
    onSalvo(); onFechar()
  }

  return (
    <Dialogo aberto={aberto} onFechar={onFechar} titulo="Novo colaborador">
      <form onSubmit={salvar} className="form">
        <label>Nome completo<input type="text" required {...campo('nome')} /></label>
        <label>CPF (opcional)<input type="text" inputMode="numeric" {...campo('cpf')} /></label>
        <label>Função<select required {...campo('funcao_id')}>{funcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
        <label>Empresa<select required {...campo('empresa_id')}>{empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
        <label>Obra<select {...campo('obra_id')}>{obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></label>
        <p className="mut">{geraveis.length ? `Vai gerar: ${geraveis.join(', ')}.` : 'Esta função não tem exigências na matriz.'}</p>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acts">
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button className="pri" disabled={salvando}>{salvando ? 'Salvando…' : 'Cadastrar'}</button>
        </div>
      </form>
    </Dialogo>
  )
}
