import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { IconCircleCheckFilled, IconAlertOctagonFilled, IconQrcodeOff } from '@tabler/icons-react'
import { supabase } from '../supabase'
import { dataBR, urlFoto, urlLogo } from '../lib'

// Página aberta pelo QR code do crachá. Pública: mostra só liberado/impedido e a identificação.
// Usuário logado da mesma conta (com acesso ao colaborador) vê também cada exigência.
const SIT = { ok: 'em dia', crit: 'vence em até 30 dias', venc: 'vencido', pend: 'sem registro' }

export default function Cracha() {
  const { codigo } = useParams()
  const [r, setR] = useState(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    document.title = 'Crachá · DocUpdate'
    supabase.rpc('consulta_cracha', { p_codigo: codigo }).then(({ data, error }) => {
      if (error) setErro('Não foi possível consultar agora. Verifique a internet e tente de novo.')
      else setR(data)
    })
  }, [codigo])

  const quando = r?.consultado_em && new Date(r.consultado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  const ok = r?.situacao === 'liberado'

  return (
    <div className="cracha-pagina">
      <div className="cracha-topo">
        {r?.logo_path ? <img src={urlLogo(r.logo_path)} alt={r.conta ?? ''} className="cracha-logo" /> : <span className="marca">Doc<span>Update</span></span>}
        {r?.conta && <span className="cracha-conta">{r.conta}</span>}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {!r && !erro && <p className="mut cracha-carregando">Consultando…</p>}

      {r && ['invalido', 'indisponivel'].includes(r.situacao) && (
        <div className="cracha-res neutro" role="status">
          <IconQrcodeOff size={56} stroke={1.5} aria-hidden="true" />
          <h1>{r.situacao === 'invalido' ? 'Crachá inválido ou desativado' : 'Consulta indisponível'}</h1>
          <p>{r.situacao === 'invalido' ? 'Este código não pertence a nenhum colaborador ativo. Procure o responsável pela segurança da obra.' : 'A consulta por crachá não está ativa para esta empresa.'}</p>
        </div>
      )}

      {r && ['liberado', 'impedido'].includes(r.situacao) && (
        <>
          <div className={`cracha-res ${ok ? 'liberado' : 'impedido'}`} role="status">
            {ok ? <IconCircleCheckFilled size={64} aria-hidden="true" /> : <IconAlertOctagonFilled size={64} aria-hidden="true" />}
            <h1>{ok ? 'LIBERADO' : 'IMPEDIDO'}</h1>
            <p>{ok ? 'Documentação exigida em dia.' : 'Pendência de documentação. Procure o responsável pela segurança da obra.'}</p>
            <p className="cracha-confira">Confira o rosto com a foto e não aceite print de tela.</p>
          </div>
          <dl className="cracha-dados card">
            {r.foto_path && <img className="cracha-foto" src={urlFoto(r.foto_path)} alt={`Foto de ${r.nome}`} />}
            <div><dt>Nome</dt><dd>{r.nome}</dd></div>
            <div><dt>Função</dt><dd>{r.funcao ?? '—'}</dd></div>
            <div><dt>Empresa</dt><dd>{r.empresa ?? '—'}</dd></div>
            <div><dt>Obra</dt><dd>{r.obra ?? '—'}</dd></div>
          </dl>
          {Array.isArray(r.detalhe) ? (
            <section className="card cracha-detalhe">
              <h2>Documentos exigidos</h2>
              <ul>
                {r.detalhe.map((d) => (
                  <li key={d.documento} className={`cd-${d.situacao}`}>
                    <span><b>{d.documento}</b>{!d.impede && <span className="mut peq"> · não impede o trabalho</span>}</span>
                    <span className="peq">{d.em_analise && d.situacao !== 'ok' ? 'em análise' : SIT[d.situacao]}{d.vencimento ? ` · ${dataBR(d.vencimento)}` : ''}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="mut peq cracha-nota">Usuários da empresa que entrarem no DocUpdate veem aqui o detalhe de cada documento.</p>
          )}
          <p className="mut peq cracha-nota">Consulta em {quando}.</p>
        </>
      )}
    </div>
  )
}
