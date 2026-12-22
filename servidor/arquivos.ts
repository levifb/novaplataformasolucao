import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { Falha } from './falha.ts'

const MB = 2 ** 20

/** Extensão, primeiros bytes e tipo de cada arquivo aceito. */
const TIPOS: { ext: string; inicio: string; tipo: string }[] = [
  { ext: 'pdf', inicio: '%PDF', tipo: 'application/pdf' },
  { ext: 'jpg', inicio: '\xff\xd8\xff', tipo: 'image/jpeg' },
  { ext: 'jpeg', inicio: '\xff\xd8\xff', tipo: 'image/jpeg' },
  { ext: 'png', inicio: '\x89PNG', tipo: 'image/png' },
  { ext: 'gif', inicio: 'GIF8', tipo: 'image/gif' },
  { ext: 'webp', inicio: 'RIFF', tipo: 'image/webp' },
]
export const limiteDe = (tipo: string) => (tipo === 'application/pdf' ? 50 : 10) * MB

export function tipoPeloNome(nome: string) {
  const ext = nome.toLowerCase().split('.').at(-1)
  const achado = nome.includes('.') ? TIPOS.find((t) => t.ext === ext) : undefined
  if (!achado) throw new Falha(400, 'Envie um PDF ou uma imagem JPG, PNG, GIF ou WebP.')
  return achado
}

export function conferirConteudo(nome: string, tamanho: number, inicio: Uint8Array) {
  const esperado = tipoPeloNome(nome)
  if (tamanho > limiteDe(esperado.tipo)) {
    throw new Falha(400, `O arquivo passa do limite de ${limiteDe(esperado.tipo) / MB} MB.`)
  }
  if (!Buffer.from(inicio).toString('latin1').startsWith(esperado.inicio)) {
    throw new Falha(400, 'O conteúdo do arquivo não corresponde à extensão dele.')
  }
  return esperado.tipo
}

/** envios/<sorteado>/Lista-de-ferias.pdf: o fim é o nome com que o arquivo abre no navegador. */
export function novoCaminho(nome: string) {
  const { ext } = tipoPeloNome(nome)
  const limpo = nome.replace(/\.[^.]*$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
  return `envios/${randomUUID()}/${limpo || 'arquivo'}.${ext}`
}
export const ehCaminho = (v: string) => /^envios\/[0-9a-f-]{36}\/[\w-]{1,80}\.[a-z]{3,4}$/.test(v)

export interface Arquivos {
  modo: 'blob' | 'direto'
  /** Autorização curta para o navegador gravar só nesse caminho. */
  autorizar(caminho: string, tipo: string): Promise<string>
  gravar(caminho: string, dados: Uint8Array, tipo: string): Promise<void>
  espiar(caminho: string): Promise<{ tamanho: number; inicio: Uint8Array } | null>
  /** Conteúdo, ou um endereço que vence em minutos e entrega só esse arquivo. */
  entregar(caminho: string): Promise<ReadableStream | URL | null>
  apagar(caminho: string): Promise<void>
}

export async function arquivosBlob(): Promise<Arquivos> {
  const { del, get, head, issueSignedToken, presignUrl, put, BlobNotFoundError } = await import('@vercel/blob')
  const { generateClientTokenFromReadWriteToken } = await import('@vercel/blob/client')
  return {
    modo: 'blob',
    autorizar: (pathname, tipo) => generateClientTokenFromReadWriteToken({
      pathname, allowedContentTypes: [tipo], maximumSizeInBytes: limiteDe(tipo),
      validUntil: Date.now() + 10 * 60_000, addRandomSuffix: false, allowOverwrite: false,
    }),
    gravar: async (caminho, dados, contentType) => {
      await put(caminho, Buffer.from(dados), { access: 'private', contentType, addRandomSuffix: false })
    },
    async espiar(caminho) {
      try {
        const { size } = await head(caminho)
        const r = await get(caminho, { access: 'private', useCache: false, headers: { Range: 'bytes=0-7' } })
        if (!r?.stream) return null
        return { tamanho: size, inicio: new Uint8Array(await new Response(r.stream).arrayBuffer()).slice(0, 8) }
      } catch (erro) {
        if (erro instanceof BlobNotFoundError) return null
        throw erro
      }
    },
    // O arquivo não passa pela função: nos testes, uma parte dos PDFs de 6 MB travava no meio.
    async entregar(pathname) {
      const validUntil = Date.now() + 10 * 60_000
      const chave = await issueSignedToken({ pathname, operations: ['get'], validUntil })
      return new URL((await presignUrl(chave, { operation: 'get', pathname, access: 'private', validUntil })).presignedUrl)
    },
    apagar: async (caminho) => { await del(caminho) },
  }
}

export function arquivosEmDisco(pasta: string): Arquivos {
  const raiz = resolve(pasta)
  const em = (caminho: string) => {
    const destino = resolve(join(raiz, caminho))
    if (!destino.startsWith(raiz + sep)) throw new Falha(400, 'Caminho inválido.')
    return destino
  }
  return {
    modo: 'direto',
    autorizar: async () => '',
    async gravar(caminho, dados) {
      await mkdir(dirname(em(caminho)), { recursive: true })
      await writeFile(em(caminho), dados)
    },
    async espiar(caminho) {
      const f = await open(em(caminho)).catch(() => null)
      if (!f) return null
      try {
        const inicio = new Uint8Array(8)
        await f.read(inicio, 0, 8, 0)
        return { tamanho: (await f.stat()).size, inicio }
      } finally {
        await f.close()
      }
    },
    async entregar(caminho) {
      const dados = await readFile(em(caminho)).catch(() => null)
      return dados && new Blob([new Uint8Array(dados)]).stream()
    },
    apagar: (caminho) => rm(em(caminho), { force: true }),
  }
}
