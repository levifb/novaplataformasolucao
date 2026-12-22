import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { criarApp } from '../../servidor/app.ts'
import { arquivosEmDisco } from '../../servidor/arquivos.ts'
import { bancoLocal } from '../../servidor/banco.ts'
import type { Servicos } from '../../servidor/contas.ts'
import { migrar } from '../../servidor/migracoes.ts'
import { cifrar } from '../../servidor/senha.ts'

export const SENHA = 'Teste#2026ok'
const cifrada = cifrar(SENHA)

export interface Carta { para: string; assunto: string; corpo: string }

export async function montar() {
  const cartas: Carta[] = []
  const relogio = { agora: new Date('2026-06-12T15:00:00Z') }
  const correio = {
    ligado: true,
    async enviar(para: string, assunto: string, corpo: string) {
      if (!correio.ligado) return false
      cartas.push({ para, assunto, corpo })
      return true
    },
  }
  const s: Servicos = {
    banco: await bancoLocal(), arquivos: arquivosEmDisco(mkdtempSync(join(tmpdir(), 'teste-'))),
    correio, agora: () => relogio.agora, site: 'https://curso.test', seguro: false,
  }
  await migrar(s.banco)
  const app = criarApp(s)

  /** Um navegador: guarda o cookie entre as chamadas. */
  function navegador() {
    let cookie = ''
    return {
      get cookie() { return cookie },
      set cookie(v) { cookie = v },
      async pedir(metodo: string, caminho: string, dados?: unknown, cabecalhos: Record<string, string> = {}) {
        const cru = dados instanceof Uint8Array
        const r = await app.request(`/api${caminho}`, {
          method: metodo, headers: { host: 'localhost', cookie, ...cabecalhos },
          body: dados === undefined ? undefined : cru ? new Blob([new Uint8Array(dados)]) : JSON.stringify(dados),
        })
        const novo = r.headers.get('set-cookie')
        if (novo) cookie = novo.split(';')[0]
        const tipo = r.headers.get('content-type') ?? ''
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const json: any = tipo.includes('json') ? await r.json() : null
        return { status: r.status, json, r }
      },
    }
  }
  type Navegador = ReturnType<typeof navegador>

  async function conta(email: string, mais: Record<string, unknown> = {}, niveis: number[] = []) {
    const d = { email, nome: email.split('@')[0], senha: await cifrada, ...mais }
    const k = Object.keys(d)
    const [{ id }] = await s.banco.q<{ id: number }>(
      `insert into usuario (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
      Object.values(d))
    for (const n of niveis) await s.banco.q('insert into usuario_nivel values ($1, $2)', [id, n])
    return id
  }
  async function entrar(email: string, senha = SENHA): Promise<Navegador> {
    const n = navegador()
    const r = await n.pedir('POST', '/entrar', { email, senha })
    if (r.status !== 200) throw new Error(`login falhou: ${r.status}`)
    return n
  }
  async function enviar(n: Navegador, nome = 'lista.pdf', dados: Uint8Array = Buffer.from('%PDF-1.4 teste')) {
    const a = await n.pedir('POST', '/envios', { nome, tamanho: dados.length })
    if (a.status !== 200) return a
    await n.pedir('PUT', `/envios/direto?caminho=${a.json.caminho}`, dados)
    return n.pedir('POST', '/envios/pronto', { caminho: a.json.caminho, nome })
  }
  const limpar = async () => {
    cartas.length = 0
    correio.ligado = true
    relogio.agora = new Date('2026-06-12T15:00:00Z')
    await s.banco.q(`truncate usuario, usuario_nivel, sessao, chave_senha, tentativa, arquivo, aula, material,
      horario, aula_extra, cancelamento, recesso, post, comentario restart identity cascade`)
  }
  return { s, app, cartas, relogio, correio, navegador, conta, entrar, enviar, limpar }
}
