// Build do app com o Supabase simulado (testes de telas e capturas do tutorial)
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
const simulado = fileURLToPath(new URL('./supabase-simulado.js', import.meta.url))
const raiz = fileURLToPath(new URL('../../', import.meta.url))
export default defineConfig({
  root: raiz,
  base: '/',
  plugins: [react(), { name: 'supabase-simulado', enforce: 'pre', resolveId(s, imp) { if (imp && imp.includes('/src/') && /^\.\.?\/(\.\.\/)?supabase$/.test(s)) return simulado } }],
  build: { outDir: fileURLToPath(new URL('./.dist', import.meta.url)), emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  logLevel: 'warn',
  define: { 'import.meta.env.VITE_SUPABASE_URL': '"https://exemplo.supabase.co"' },
})
