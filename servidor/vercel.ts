// Entrada da função na Vercel. scripts/montar.ts junta tudo num arquivo só.
import { getRequestListener } from '@hono/node-server'
import { criarApp } from './app.ts'
import { arquivosBlob } from './arquivos.ts'
import { bancoNeon } from './banco.ts'
import { correioSmtp } from './emails.ts'

const { DATABASE_URL, SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env
if (!DATABASE_URL) throw new Error('Defina DATABASE_URL.')

const app = criarApp({
  banco: await bancoNeon(DATABASE_URL),
  arquivos: await arquivosBlob(),
  correio: correioSmtp(process.env),
  agora: () => new Date(),
  site: SITE_URL || `https://${VERCEL_PROJECT_PRODUCTION_URL}`,
  seguro: true,
})

export default getRequestListener(app.fetch)
