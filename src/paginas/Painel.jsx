import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useAuth } from '../auth'
import { RegistroDialogo } from '../componentes'
import { dataBR, hojeISO } from '../lib'
import GraficoEfetivo, { calcularEfetivo } from '../GraficoEfetivo'
import { IconUsers, IconAlertOctagon, IconAlertTriangle, IconCalendarTime } from '@tabler/icons-react'

// Quadro do topo do Painel (modelo B: faixa colorida à esquerda e ícone no canto)
function Kpi({ cor, Icone, num, rotulo, para }) {
  const corpo = <>
    <Icone className="kpi-icone" size={22} stroke={1.75} aria-hidden="true" />
    <div className="num">{num}</div><small>{rotulo}</small>
  </>
  return para
    ? <Link to={para} className={`kpi kb ${cor}`}>{corpo}</Link>
    : <div className={`kpi kb ${cor}`}>{corpo}</div>
}

export default function Painel() {
  const { obrigacoes, obras, carregando, naObra, nomeObra, recarregar, obraSel } = useDados()
  const [editando, setEditando] = useState(null)
  const { perfil } = useAuth()
  const [colabs, setColabs] = useState([])
  const [eventos, setEventos] = useState([])

  useEffect(() => {
    Promise.all([
      supabase.from('colaboradores').select('id, obra_id, ativo'),
      supabase.from('colaborador_eventos').select('colaborador_id, obra_id, ativo, em').order('em'),
    ]).then(([c, e]) => { setColabs(c.data ?? []); setEventos(e.data ?? []) })
  }, [obrigacoes])

  const itens = useMemo(() => obrigacoes.filter(naObra), [obrigacoes, naObra])
  const conta = (k) => itens.filter((i) => i.situacao === k).length
  const emDia = (lista) => (lista.length ? Math.round((lista.filter((i) => !['venc', 'pend'].includes(i.situacao)).length / lista.length) * 100) : 100)
  const qtdFuncionarios = colabs.filter((c) => c.ativo && (obraSel === 'todas' || c.obra_id === obraSel)).length
  const meses = useMemo(() => calcularEfetivo(eventos), [eventos])
  const pend = itens.filter((i) => i.situacao === 'pend')
  const verLista = perfil?.papel !== 'tecnico' // técnico não tem a tela Documentos
  const porObra = obras
    .filter((o) => obraSel === 'todas' || o.id === obraSel)
    .map((o) => ({ o, p: emDia(obrigacoes.filter((i) => i.obra_id === o.id)) }))

  if (carregando) return <p className="mut">Carregando…</p>

  return (
    <>
      <h2>{emDia(itens)}% dos documentos em dia</h2>
      <p className="sub">{itens.length} obrigações monitoradas · situação em {dataBR(hojeISO())}</p>

      <div className="kpis kpis-b">
        <Kpi cor="azul" Icone={IconUsers} num={qtdFuncionarios} rotulo={qtdFuncionarios === 1 ? 'Funcionário ativo' : 'Funcionários ativos'} para="/cadastros/equipe" />
        <Kpi cor="r" Icone={IconAlertOctagon} num={conta('venc')} rotulo="Documentos vencidos" para={verLista && '/documentos?situacao=venc'} />
        <Kpi cor="o" Icone={IconAlertTriangle} num={conta('crit')} rotulo="Vencem em até 30 dias" para={verLista && '/documentos?situacao=crit'} />
        <Kpi cor="n" Icone={IconCalendarTime} num={conta('aten')} rotulo="Vencem entre 31 e 90 dias" para={verLista && '/documentos?situacao=aten'} />
      </div>

      <div className="grid">
        <section className="card">
          <h3>Colaboradores por obra · mês a mês</h3>
          <GraficoEfetivo meses={meses} obras={obras} obraSel={obraSel} />
        </section>

        <div className="coluna">
          {porObra.length > 0 && (
            <section className="card">
              <h3>Conformidade por obra</h3>
              {porObra.map(({ o, p }) => (
                <div key={o.id}>
                  <b>{o.nome}</b> <span className="num dir">{p}%</span>
                  <div className="bar"><i style={{ width: `${p}%` }} /></div>
                </div>
              ))}
            </section>
          )}
          <section className="card">
            <h3>Sem registro ({pend.length})</h3>
            {pend.length === 0 && <p className="vazio">Tudo registrado.</p>}
            {pend.slice(0, 8).map((i) => (
              <div className="row duas" key={i.tipo_id + i.ref_id}>
                <div><b>{i.tipo_nome}</b><span>{i.ref_nome}</span></div>
                <button className="sm" onClick={() => setEditando(i)}>Registrar</button>
              </div>
            ))}
            {pend.length > 8 && (perfil?.papel === 'tecnico'
              ? <p className="mut peq">E mais {pend.length - 8}. Veja por Cadastros › Equipe e Equipamentos.</p>
              : <p><Link to="/documentos?situacao=pend">Ver todos</Link></p>)}
          </section>
        </div>
      </div>

      <RegistroDialogo item={editando} onFechar={() => setEditando(null)} onSalvo={recarregar} />
    </>
  )
}
