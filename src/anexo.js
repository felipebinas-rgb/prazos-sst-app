// Prepara o anexo antes do envio: só PDF, JPG e PNG (HEIC do iPhone vira JPG),
// fotos são reduzidas no próprio aparelho (até 2 MB). PDF: até 2 MB para colaboradores e
// equipamentos; até 10 MB para documentos de obra e de empresa (programas e laudos).
// No servidor (bucket 'anexos') o teto é 10 MB e só PDF, JPG e PNG.

export const LIMITE_ANEXO = 2 * 1024 * 1024
export const LIMITE_ANEXO_GRANDE = 10 * 1024 * 1024
export const limiteDoAlvo = (alvo) => (['obra', 'empresa'].includes(alvo) ? LIMITE_ANEXO_GRANDE : LIMITE_ANEXO)
export const ACEITA_ANEXO = '.pdf,.jpg,.jpeg,.png,.heic,.heif,application/pdf,image/jpeg,image/png,image/heic,image/heif'
const mb = (n) => (n / 1024 / 1024).toFixed(1).replace('.', ',')

const ext = (f) => (f.name.split('.').pop() || '').toLowerCase()
const ehPDF = (f) => f.type === 'application/pdf' || ext(f) === 'pdf'
const ehHEIC = (f) => /image\/hei[cf]/.test(f.type) || ['heic', 'heif'].includes(ext(f))
const ehFoto = (f) => ['image/jpeg', 'image/png'].includes(f.type) || ['jpg', 'jpeg', 'png'].includes(ext(f))

async function carregarImagem(blob) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }) } catch { /* tenta pelo <img> */ }
  }
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally { URL.revokeObjectURL(url) }
}

// Reduz a foto (lado maior) e grava em JPG; tenta tamanhos menores até caber no limite
async function comprimir(blob) {
  const img = await carregarImagem(blob)
  const largura = img.width, altura = img.height
  for (const [lado, qualidade] of [[2000, 0.8], [1600, 0.72], [1280, 0.65], [1024, 0.6]]) {
    const escala = Math.min(1, lado / Math.max(largura, altura))
    const c = document.createElement('canvas')
    c.width = Math.round(largura * escala); c.height = Math.round(altura * escala)
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height) // PNG transparente fica com fundo branco
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const saida = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', qualidade))
    if (saida && saida.size <= LIMITE_ANEXO) return saida
  }
  throw new Error('Não foi possível reduzir a foto para até 2 MB. Tire a foto com menos zoom ou envie em PDF.')
}

// Devolve { arquivo, extensao, aviso } pronto para enviar, ou lança um erro com mensagem para o usuário
export async function prepararAnexo(f, limite = LIMITE_ANEXO) {
  if (ehPDF(f)) {
    if (f.size > limite) {
      throw new Error(`O PDF tem ${mb(f.size)} MB e o limite para este documento é ${Math.round(limite / 1048576)} MB. Reduza o tamanho (ex.: "Reduzir tamanho do arquivo" no leitor de PDF, ou digitalize em preto e branco / menor resolução) e tente de novo.`)
    }
    return { arquivo: f, tipo: 'application/pdf', extensao: 'pdf', aviso: '' }
  }
  let foto = f
  if (ehHEIC(f)) {
    const { default: heic2any } = await import('heic2any')
    const r = await heic2any({ blob: f, toType: 'image/jpeg', quality: 0.85 })
    foto = Array.isArray(r) ? r[0] : r
  } else if (!ehFoto(f)) {
    throw new Error('Formato não aceito. Envie PDF, JPG ou PNG (foto do iPhone também serve).')
  }
  const reduzida = await comprimir(foto)
  return {
    arquivo: reduzida, tipo: 'image/jpeg', extensao: 'jpg',
    aviso: reduzida.size < f.size ? `Foto reduzida de ${mb(f.size)} MB para ${mb(reduzida.size)} MB.` : '',
  }
}

// Foto de rosto do colaborador (crachá): recorte quadrado no centro, 480 px, JPG até 200 KB
export async function prepararFotoRosto(f) {
  let foto = f
  if (ehHEIC(f)) {
    const { default: heic2any } = await import('heic2any')
    const r = await heic2any({ blob: f, toType: 'image/jpeg', quality: 0.85 })
    foto = Array.isArray(r) ? r[0] : r
  } else if (!(/^image\//.test(f.type) || ['jpg', 'jpeg', 'png', 'webp'].includes(ext(f)))) {
    throw new Error('Envie uma foto (JPG ou PNG; foto do iPhone também serve).')
  }
  const img = await carregarImagem(foto)
  const lado = Math.min(img.width, img.height)
  const sx = (img.width - lado) / 2, sy = Math.max(0, (img.height - lado) / 2 - lado * 0.08) // um pouco acima do centro: rosto
  for (const [px, q] of [[480, 0.82], [400, 0.75], [320, 0.7]]) {
    const c = document.createElement('canvas')
    c.width = px; c.height = px
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, px, px)
    ctx.drawImage(img, sx, sy, lado, lado, 0, 0, px, px)
    const saida = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q))
    if (saida && saida.size <= 200 * 1024) return saida
  }
  throw new Error('Não foi possível reduzir a foto. Tente outra.')
}
