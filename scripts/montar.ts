// Monta o que vai para a Vercel: o site estático e uma função com o servidor.
// Formato: https://vercel.com/docs/build-output-api
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import { bancoNeon } from '../servidor/banco.ts'
import { CABECALHOS } from '../servidor/cabecalhos.ts'
import { migrar } from '../servidor/migracoes.ts'

const SAIDA = '.vercel/output'
const FUNCAO = `${SAIDA}/functions/api.func`
await rm(SAIDA, { recursive: true, force: true })

await build({ build: { outDir: `${SAIDA}/static`, emptyOutDir: true } })
await build({
  configFile: false,
  publicDir: false,
  build: {
    ssr: 'servidor/vercel.ts', outDir: FUNCAO, target: 'node24',
    rolldownOptions: {
      // O banco local só existe fora da Vercel.
      external: ['@electric-sql/pglite'],
      output: { entryFileNames: 'index.mjs', chunkFileNames: '[name]-[hash].mjs' },
    },
  },
  ssr: { noExternal: true },
})
await mkdir(FUNCAO, { recursive: true })
await writeFile(`${FUNCAO}/.vc-config.json`, JSON.stringify({
  runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false,
  supportsResponseStreaming: true, maxDuration: 60,
  regions: ['gru1'], // São Paulo, ao lado do banco
}))
await writeFile(`${SAIDA}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: '/(.*)', headers: { ...CABECALHOS, 'Strict-Transport-Security': 'max-age=31536000' }, continue: true },
    { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '/api/(.*)', dest: '/api' },
    { handle: 'filesystem' },
    { src: '/assets/(.*)', status: 404 },
    { src: '/(.*)', dest: '/index.html' },
  ],
}))

if (process.env.VERCEL_ENV === 'production') {
  if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL.')
  console.log(`Migrações aplicadas: ${await migrar(await bancoNeon(process.env.DATABASE_URL))}`)
}
