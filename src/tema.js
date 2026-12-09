import { useEffect, useState } from 'react'

// Tema do app: 'auto' (segue o aparelho), 'claro' ou 'escuro'. Guardado no navegador.
const CHAVE = 'tema'
const midia = () => window.matchMedia?.('(prefers-color-scheme: dark)')

export function lerTema() {
  try { return localStorage.getItem(CHAVE) || 'auto' } catch { return 'auto' }
}

export function aplicarTema(tema) {
  document.documentElement.style.colorScheme = tema === 'claro' ? 'light' : tema === 'escuro' ? 'dark' : 'light dark'
}

export function useTema() {
  const [tema, setTemaEstado] = useState(lerTema)
  const [sistemaEscuro, setSistemaEscuro] = useState(() => Boolean(midia()?.matches))

  useEffect(() => {
    const m = midia()
    if (!m) return
    const ouvir = (e) => setSistemaEscuro(e.matches)
    m.addEventListener('change', ouvir)
    return () => m.removeEventListener('change', ouvir)
  }, [])

  function setTema(t) {
    try { localStorage.setItem(CHAVE, t) } catch { /* sem storage: vale só nesta visita */ }
    aplicarTema(t)
    setTemaEstado(t)
  }

  const escuro = tema === 'escuro' || (tema === 'auto' && sistemaEscuro)
  return { tema, setTema, escuro }
}
