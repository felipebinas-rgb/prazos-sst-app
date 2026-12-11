import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

// Verificação anti-robô (Cloudflare Turnstile) em Entrar, Esqueci a senha e Criar conta.
// Fica DESLIGADA enquanto a chave do site estiver vazia. Para ligar:
//  1) criar o widget no painel da Cloudflare (domínio app.docupdate.com.br) e colar a chave do site abaixo;
//  2) publicar o app;
//  3) só então ligar a proteção no Supabase (Auth › Attack Protection › Turnstile, com a chave secreta)
//     e cadastrar a mesma chave secreta como secret TURNSTILE_SECRET (usada pela função criar-conta).
// Ligar o Supabase antes do passo 2 trava o login.
export const TURNSTILE_SITE_KEY = '0x4AAAAAAGrWWZjolqCA0OuG'
export const captchaAtivo = Boolean(TURNSTILE_SITE_KEY)

let carregando = null
function carregarScript() {
  if (window.turnstile) return Promise.resolve()
  if (!carregando) {
    carregando = new Promise((ok, erro) => {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.onload = ok
      s.onerror = () => { carregando = null; erro(new Error('Não foi possível carregar a verificação anti-robô.')) }
      document.head.appendChild(s)
    })
  }
  return carregando
}

// onToken(token | null). ref.current.reset() pede um token novo (cada token vale uma vez).
export const Captcha = forwardRef(function Captcha({ onToken }, ref) {
  const caixa = useRef(null)
  const id = useRef(null)
  const aviso = useRef(onToken)
  aviso.current = onToken

  useImperativeHandle(ref, () => ({
    reset() { if (id.current != null && window.turnstile) { aviso.current(null); window.turnstile.reset(id.current) } },
  }))

  useEffect(() => {
    if (!captchaAtivo) return
    let vivo = true
    carregarScript().then(() => {
      if (!vivo || !caixa.current) return
      id.current = window.turnstile.render(caixa.current, {
        sitekey: TURNSTILE_SITE_KEY,
        language: 'pt-br',
        theme: 'dark',
        callback: (t) => aviso.current(t),
        'expired-callback': () => aviso.current(null),
        'error-callback': () => aviso.current(null),
      })
    }).catch(() => aviso.current(null))
    return () => { vivo = false; if (id.current != null && window.turnstile) window.turnstile.remove(id.current); id.current = null }
  }, [])

  if (!captchaAtivo) return null
  return <div ref={caixa} className="captcha" />
})
