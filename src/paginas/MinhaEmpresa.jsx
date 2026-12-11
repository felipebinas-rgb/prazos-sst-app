import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { useDados } from '../dados'
import { BarraStatus, DocumentosDoItem, Pill } from '../componentes'
import FormEmpresa, { cadastroIncompleto } from '../FormEmpresa'
import { dataBR, traduzErro } from '../lib'

// Contratada: documentos da própria empresa (para enviar) e os dados cadastrais dela.
export default function MinhaEmpresa() {
  const { perfil } = useAuth()
  const { obrigacoesTodas } = useDados()
  const [empresa, setEmpresa] = useState(null)
  const [erro, setErro] = useState('')
  const [editando, setEditando] = useState(false)
  const [docs, setDocs] = useState(false)

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('empresas').select('*').eq('id', perfil.empresa_id).maybeSingle()
    if (error) setErro(traduzErro(error))
    setEmpresa(data)
  }, [perfil.empresa_id])
  useEffect(() => { carregar() }, [carregar])

  if (!empresa) return <p className="mut">{erro || 'Carregando…'}</p>
  const lista = obrigacoesTodas.filter((i) => i.alvo === 'empresa' && i.ref_id === empresa.id && i.situacao !== 'na')
  const endereco = [empresa.logradouro && `${empresa.logradouro}, ${empresa.numero}${empresa.complemento ? ` – ${empresa.complemento}` : ''}`, empresa.bairro, empresa.cidade && `${empresa.cidade}/${empresa.uf}`, empresa.cep].filter(Boolean).join(' · ')

  return (
    <>
      <h2>{empresa.nome}</h2>
      <p className="sub">{empresa.cnpj ? `CNPJ ${empresa.cnpj}` : 'CNPJ não informado'} · documentos e dados da sua empresa</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <BarraStatus alvo="empresa" itens={lista} />

      <section className="card secao">
        <div className="cab-secao"><h3>Documentos da empresa</h3><button className="pri" onClick={() => setDocs(true)}>Enviar ou renovar documentos</button></div>
        {lista.length === 0 ? <p className="vazio">Nenhum documento de empresa exigido no momento.</p> : (
          <table className="stack">
            <thead><tr><th>Documento</th><th>Vencimento</th><th>Situação</th></tr></thead>
            <tbody>
              {lista.map((i) => (
                <tr key={i.tipo_id}>
                  <td data-l="Documento"><b>{i.tipo_nome}</b></td>
                  <td data-l="Vencimento">{i.vencimento ? dataBR(i.vencimento) : '—'}</td>
                  <td data-l="Situação"><Pill s={i.situacao} />{i.analise === 'pendente' && <span className="pill analise">Aguardando aprovação</span>}{i.analise === 'reprovado' && <span className="pill venc">Envio reprovado</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card secao">
        <div className="cab-secao"><h3>Dados da empresa</h3><button onClick={() => setEditando(true)}>Atualizar dados</button></div>
        {cadastroIncompleto(empresa) && <p className="crit">Cadastro incompleto: clique em Atualizar dados e preencha o que falta.</p>}
        <dl className="dados-empresa">
          <div><dt>Telefone</dt><dd>{empresa.telefone || '—'}</dd></div>
          <div><dt>E-mail</dt><dd>{empresa.email || '—'}</dd></div>
          <div><dt>Responsável</dt><dd>{empresa.responsavel || '—'}</dd></div>
          <div><dt>Endereço</dt><dd>{endereco || '—'}</dd></div>
        </dl>
      </section>

      <FormEmpresa aberto={editando} empresa={empresa} modo="contratada" onFechar={() => setEditando(false)} onSalvo={carregar} />
      {docs && <DocumentosDoItem alvo="empresa" item={empresa} onFechar={() => setDocs(false)} />}
    </>
  )
}
