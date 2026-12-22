// Plataforma inteira no seu computador, sem conta em serviço nenhum.
// Banco e arquivos ficam em .local/; com --memoria, somem ao fechar.
import { readFile } from 'node:fs/promises'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { criarApp } from './app.ts'
import { arquivosEmDisco } from './arquivos.ts'
import { bancoLocal } from './banco.ts'
import type { Servicos } from './contas.ts'
import { criarDemo, SENHA_DEMO } from './demo.ts'
import { correioSmtp } from './emails.ts'
import { migrar } from './migracoes.ts'
import { CABECALHOS } from './cabecalhos.ts'

export async function subir({ porta, memoria }: { porta: number; memoria: boolean }) {
  const servicos: Servicos = {
    banco: await bancoLocal(memoria ? undefined : '.local/banco'),
    arquivos: arquivosEmDisco(memoria ? mkdtempSync(join(tmpdir(), 'solucao-')) : '.local/arquivos'),
    correio: correioSmtp(process.env),
    agora: () => new Date(),
    site: `http://localhost:${porta}`,
    seguro: false,
  }
  await migrar(servicos.banco)
  if (!(await servicos.banco.q('select 1 from usuario limit 1')).length) await criarDemo(servicos)

  const app = new Hono()
  app.route('/', criarApp(servicos))
  app.use(async (c, next) => {
    await next()
    for (const [k, v] of Object.entries(CABECALHOS)) c.header(k, v)
  })
  app.use(serveStatic({ root: 'dist' }))
  app.get('*', async (c) => c.html(await readFile('dist/index.html', 'utf8')))
  const servidor = serve({ fetch: app.fetch, port: porta })
  return { servicos, fechar: () => servidor.close() }
}

if (import.meta.main) {
  const porta = Number(process.env.PORT ?? 8787)
  await subir({ porta, memoria: process.argv.includes('--memoria') })
  console.log(`http://localhost:${porta}  (contas @demo.test, senha ${SENHA_DEMO})`)
}
