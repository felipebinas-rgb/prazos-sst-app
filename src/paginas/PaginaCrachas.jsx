import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconPrinter } from '@tabler/icons-react'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { useDados } from '../dados'
import Crachas from '../Crachas'
import { temModulo, traduzErro } from '../lib'

// Crachás (módulo adicional): imprimir os crachás com QR e ver quem está sem foto. Admin e técnico.
export default function PaginaCrachas() {
  const { perfil } = useAuth()
  const { obraSel, obrigacoes } = useDados()
  const [colabs, setColabs] = useState(null)
  const [funcoes, setFuncoes] = useState([])
  const [empresas, setEmpresas] = useState([])
  const [empresa, setEmpresa] = useState('')
  const [soSemFoto, setSoSemFoto] = useState(false)
  const [imprimindo, setImprimindo] = useState(false)
  const [erro, setErro] = useState('')
  const [naoImpede, setNaoImpede] = useState(new Set())

  useEffect(() => {
    Promise.all([
      supabase.from('colaboradores').select('id, nome, funcao_id, empresa_id, obra_id, cracha_codigo, foto_path').eq('ativo', true).order('nome'),
      supabase.from('funcoes').select('id, nome'),
      supabase.from('empresas').select('id, nome, propria').eq('ativa', true).order('nome'),
      supabase.from('tipos_documento').select('id').eq('impede', false),
    ]).then(([c, f, e, t]) => {
      const falha = c.error || f.error || e.error || t.error
      setNaoImpede(new Set((t.data ?? []).map((x) => x.id)))
      if (falha) setErro(traduzErro(falha))
      setColabs(c.data ?? []); setFuncoes(f.data ?? [])
      setEmpresas((e.data ?? []).sort((a, b) => Number(b.propria) - Number(a.propria)))
    })
  }, [])

  const nome = (lista, id) => lista.find((x) => x.id === id)?.nome ?? '—'
  const naObra = useMemo(() => (colabs ?? []).filter((c) => (obraSel === 'todas' || c.obra_id === obraSel) && (!empresa || c.empresa_id === empresa)), [colabs, obraSel, empresa])
  const lista = soSemFoto ? naObra.filter((c) => !c.foto_path) : naObra
  const semFoto = naObra.filter((c) => !c.foto_path).length
  const impedido = (id) => obrigacoes.some((i) => i.alvo === 'colaborador' && i.ref_id === id && ['venc', 'pend'].includes(i.situacao) && !naoImpede.has(i.tipo_id))

  if (!temModulo(perfil.contas, 'cracha')) {
    return (<><h2>Crachás</h2><p className="vazio">O módulo de crachás com QR code não está ativo nesta conta. Fale com a DocUpdate para ativar.</p></>)
  }

  return (
    <>
      <h2>Crachás</h2>
      <p className="sub">Crachás com QR code: na portaria, a leitura mostra na hora se o colaborador está liberado. Vale para a obra escolhida no topo.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="tools">
        <button className="pri" onClick={() => setImprimindo(true)} disabled={!lista.length}><IconPrinter size={18} stroke={1.75} aria-hidden="true" /> Imprimir crachás ({lista.length})</button>
        <select value={empresa} onChange={(e) => setEmpresa(e.target.value)} aria-label="Empresa">
          <option value="">Todas as empresas</option>
          {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}{e.propria ? ' (própria)' : ''}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={soSemFoto} onChange={(e) => setSoSemFoto(e.target.checked)} /> Só sem foto ({semFoto})</label>
      </div>
      {semFoto > 0 && <p className="mut peq">{semFoto} {semFoto === 1 ? 'colaborador está' : 'colaboradores estão'} sem foto. A foto ajuda o porteiro a conferir o rosto: adicione em <Link to="/cadastros/equipe">Equipe</Link> › Editar.</p>}
      {colabs === null ? <p className="mut">Carregando…</p> : lista.length === 0 ? <p className="vazio">Nenhum colaborador ativo com esses filtros.</p> : (
        <table className="stack">
          <thead><tr><th>Nome</th><th>Função</th><th>Empresa</th><th>Foto</th><th>Hoje</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td data-l="Nome"><b>{c.nome}</b></td>
                <td data-l="Função">{nome(funcoes, c.funcao_id)}</td>
                <td data-l="Empresa">{nome(empresas, c.empresa_id)}</td>
                <td data-l="Foto">{c.foto_path ? 'Sim' : <span className="pill pend">Sem foto</span>}</td>
                <td data-l="Hoje">{impedido(c.id) ? <span className="pill venc">Impedido</span> : <span className="pill ok">Liberado</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Crachas aberto={imprimindo} onFechar={() => setImprimindo(false)} colaboradores={lista}
        nomeDe={{ funcao: (id) => nome(funcoes, id), empresa: (id) => nome(empresas, id) }} conta={perfil.contas} />
    </>
  )
}
