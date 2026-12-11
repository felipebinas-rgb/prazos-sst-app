import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Dialogo } from './componentes'
import { urlFoto, urlLogo } from './lib'

// Impressão dos crachás: cartões de 85 × 54 mm (tamanho de cartão), 10 por folha A4, com QR code.
export const linkCracha = (codigo) => `${window.location.origin}${import.meta.env.BASE_URL}cracha/${codigo}`

export default function Crachas({ aberto, onFechar, colaboradores, nomeDe, conta }) {
  const [marcados, setMarcados] = useState(new Set())
  const [qrs, setQrs] = useState(null)
  const [erro, setErro] = useState('')

  useEffect(() => { if (aberto) { setMarcados(new Set(colaboradores.map((c) => c.id))); setQrs(null); setErro('') } }, [aberto, colaboradores])

  async function gerar() {
    setErro('')
    try {
      const QR = (await import('qrcode')).default
      const lista = colaboradores.filter((c) => marcados.has(c.id))
      const svgs = await Promise.all(lista.map((c) => QR.toString(linkCracha(c.cracha_codigo), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })))
      setQrs(lista.map((c, i) => ({ c, svg: svgs[i] })))
    } catch (x) { setErro(`Não foi possível gerar os QR codes: ${x.message}`) }
  }

  // Imprime assim que os QR codes ficam prontos
  useEffect(() => {
    if (!qrs) return
    document.body.classList.add('imprimindo-crachas')
    const titulo = document.title
    document.title = 'Crachás DocUpdate'
    const fim = () => { document.body.classList.remove('imprimindo-crachas'); document.title = titulo; window.removeEventListener('afterprint', fim) }
    window.addEventListener('afterprint', fim)
    const t = setTimeout(() => window.print(), 300)
    return () => { clearTimeout(t); fim() }
  }, [qrs])

  const todos = marcados.size === colaboradores.length
  const nomeConta = conta?.nome_fantasia || conta?.razao_social || ''

  return (
    <>
      <Dialogo aberto={aberto} onFechar={onFechar} titulo="Imprimir crachás">
        <p className="mut">Cada crachá tem um QR code. Lido pela câmera do celular, mostra se o colaborador está <b>liberado</b> ou <b>impedido</b>; quem estiver logado no DocUpdate vê também o detalhe dos documentos. São 10 crachás (85 × 54 mm) por folha A4: imprima em papel mais grosso ou plastifique.</p>
        <label className="check"><input type="checkbox" checked={todos} onChange={(e) => setMarcados(e.target.checked ? new Set(colaboradores.map((c) => c.id)) : new Set())} /> Todos ({colaboradores.length})</label>
        <ul className="crachas-lista">
          {colaboradores.map((c) => (
            <li key={c.id}><label className="check"><input type="checkbox" checked={marcados.has(c.id)}
              onChange={(e) => { const n = new Set(marcados); e.target.checked ? n.add(c.id) : n.delete(c.id); setMarcados(n) }} /> {c.nome}<span className="mut peq"> · {nomeDe.funcao(c.funcao_id)}</span></label></li>
          ))}
        </ul>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acts">
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button className="pri" disabled={!marcados.size} onClick={gerar}>Gerar PDF ({marcados.size})</button>
        </div>
      </Dialogo>
      {qrs && createPortal(
        <div className="crachas-impressao" aria-hidden="true">
          {qrs.map(({ c, svg }) => (
            <div key={c.id} className="cracha-cartao">
              <div className="cc-topo">
                {conta?.logo_path ? <img src={urlLogo(conta.logo_path)} alt="" /> : <b>{nomeConta}</b>}
              </div>
              <div className="cc-corpo">
                {c.foto_path && <img className="cc-foto" src={urlFoto(c.foto_path)} alt="" />}
                <div className="cc-dados">
                  <b className="cc-nome">{c.nome}</b>
                  <span>{nomeDe.funcao(c.funcao_id)}</span>
                  <span className="cc-emp">{nomeDe.empresa(c.empresa_id)}</span>
                </div>
                <div className="cc-qr" dangerouslySetInnerHTML={{ __html: svg }} />
              </div>
              <div className="cc-rodape">Aponte a câmera para ver se está liberado · DocUpdate</div>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
