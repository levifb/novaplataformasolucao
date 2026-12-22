import { beforeEach, describe, expect, test } from 'vitest'
import { ehCaminho, novoCaminho } from '../../servidor/arquivos.ts'
import { montar } from './base.ts'

const t = await montar()
type N = Awaited<ReturnType<typeof t.entrar>>
let aluno: N, prof: N
const q = (sql: string, p?: unknown[]) => t.s.banco.q<{ id: number }>(sql, p)

const aula = async (titulo: string, nivel = 1, data = '2026-06-01', gravacao = '') =>
  (await q('insert into aula (titulo, nivel_id, data, link_gravacao) values ($1, $2, $3, $4) returning id',
    [titulo, nivel, data, gravacao]))[0].id
const post = async (titulo: string, nivel: number | null, mais: { texto?: string; aberto?: boolean } = {}) =>
  (await q(`insert into post (titulo, nivel_id, texto, comentarios_habilitados, autor_id)
            values ($1, $2, $3, $4, (select id from usuario where nome = 'prof')) returning id`,
    [titulo, nivel, mais.texto ?? 'texto', mais.aberto ?? true]))[0].id
const titulos = async (n: N, url: string) => (await n.pedir('GET', url)).json.itens.map((i: { titulo: string }) => i.titulo)

beforeEach(async () => {
  await t.limpar()
  await t.conta('aluno@teste.com', {}, [1])
  await t.conta('prof@teste.com', { professor: true })
  aluno = await t.entrar('aluno@teste.com')
  prof = await t.entrar('prof@teste.com')
})

describe('portas fechadas', () => {
  const rotas = [
    'GET /eu', 'POST /sair', 'GET /inicio', 'GET /aulas', 'GET /aulas/1', 'GET /materiais', 'GET /calendario',
    'GET /posts', 'POST /posts', 'GET /posts/1', 'POST /aulas/1/comentarios', 'POST /posts/1/comentarios',
    'PUT /comentarios/1', 'DELETE /comentarios/1', 'GET /arquivo/aula/1', 'GET /arquivo/imagem/1',
    'POST /envios', 'PUT /envios/direto', 'POST /envios/pronto', 'GET /admin/aulas', 'POST /admin/aulas',
    'GET /admin/aulas/1', 'PUT /admin/aulas/1', 'DELETE /admin/aulas/1', 'POST /admin/alunos/1/link',
  ].map((r) => r.split(' '))
  // Quem acrescentar uma rota precisa acrescentá-la aqui.
  test('a lista acima tem todas as rotas', () => {
    const publicas = ['POST /api/entrar', 'POST /api/senha/pedir', 'GET /api/senha/:chave', 'POST /api/senha/:chave']
    const doApp = new Set(t.app.routes.filter((r) => r.method !== 'ALL').map((r) => `${r.method} ${r.path}`))
    expect(doApp.size - publicas.length).toBe(23)
    for (const p of publicas) expect(doApp).toContain(p)
  })
  test.each(rotas)('%s %s exige login', async (metodo, url) => {
    expect((await t.navegador().pedir(metodo, url, metodo === 'GET' ? undefined : {})).status).toBe(401)
  })
  test('assinante entra, mas não vê nada', async () => {
    await t.conta('ass@teste.com', { perfil: 'assinante' }, [1])
    await post('Geral', null)
    const n = await t.entrar('ass@teste.com')
    expect((await n.pedir('GET', '/eu')).json).toMatchObject({ acesso: false, niveis: [] })
    for (const [metodo, url] of rotas.slice(2)) {
      expect((await n.pedir(metodo, url, metodo === 'GET' ? undefined : {})).status, url).toBe(403)
    }
    expect((await n.pedir('POST', '/sair')).status).toBe(200)
  })
})

describe('aulas', () => {
  test('da mais nova para a mais antiga, só do nível, 10 por página', async () => {
    for (let i = 1; i <= 11; i++) await aula(`A${i}`, 1, `2026-05-${String(i).padStart(2, '0')}`)
    await aula('Outro nível', 2)
    const p1 = (await aluno.pedir('GET', '/aulas')).json
    expect(p1.itens.map((a: { titulo: string }) => a.titulo)).toEqual(
      ['A11', 'A10', 'A9', 'A8', 'A7', 'A6', 'A5', 'A4', 'A3', 'A2'])
    expect(p1.paginas).toBe(2)
    expect(await titulos(aluno, '/aulas?pagina=2')).toEqual(['A1'])
    expect(await titulos(aluno, '/aulas?pagina=99')).toEqual(['A1'])
    expect(await titulos(aluno, '/aulas?pagina=abc&nivel=x')).toHaveLength(10)
  })
  test('filtro de nível e busca se somam; busca ignora acento', async () => {
    await aula('Álgebra', 1)
    await aula('Álgebra II', 2)
    await aula('Grafos', 2)
    expect(await titulos(prof, '/aulas?nivel=2&q=algebra')).toEqual(['Álgebra II'])
    expect(await titulos(prof, '/aulas?q=ÁLG')).toHaveLength(2)
    expect(await titulos(prof, '/aulas?q=100%25')).toEqual([])
    expect(await titulos(aluno, '/aulas?nivel=2')).toEqual([])
  })
  test('avisa o que já tem gravação e material', async () => {
    await aula('A', 1, '2026-06-01', 'https://drive.google.com/file/d/abc-1/view')
    expect((await aluno.pedir('GET', '/aulas')).json.itens[0]).toMatchObject({ gravacao: true, material: false })
  })
  test('detalhe traz o id do Drive; outro nível é 404', async () => {
    const a = await aula('A', 1, '2026-06-01', 'https://drive.google.com/file/d/abc-1/view?usp=x')
    const b = await aula('B', 1, '2026-06-01', 'https://exemplo.com/v')
    expect((await aluno.pedir('GET', `/aulas/${a}`)).json.drive_id).toBe('abc-1')
    expect((await aluno.pedir('GET', `/aulas/${b}`)).json.drive_id).toBeNull()
    expect((await aluno.pedir('GET', `/aulas/${await aula('C', 2)}`)).status).toBe(404)
    for (const id of ['0', 'x', '99999999999']) expect((await aluno.pedir('GET', `/aulas/${id}`)).status).toBe(404)
  })
})

describe('comentários', () => {
  test('autor edita e exclui o próprio; professor só exclui; colega não mexe', async () => {
    const id = await aula('A')
    await aluno.pedir('POST', `/aulas/${id}/comentarios`, { texto: ' Dúvida ' })
    await t.conta('colega@teste.com', {}, [1])
    const colega = await t.entrar('colega@teste.com')
    const ver = async (n: N) => (await n.pedir('GET', `/aulas/${id}`)).json.comentarios
    expect((await ver(aluno))[0]).toMatchObject({ texto: 'Dúvida', editavel: true, excluivel: true, professor: false })
    expect((await ver(prof))[0]).toMatchObject({ editavel: false, excluivel: true })
    expect((await ver(colega))[0]).toMatchObject({ editavel: false, excluivel: false })
    const url = `/comentarios/${(await ver(aluno))[0].id}`
    expect((await colega.pedir('PUT', url, { texto: 'x' })).status).toBe(403)
    expect((await colega.pedir('DELETE', url)).status).toBe(403)
    expect((await prof.pedir('PUT', url, { texto: 'x' })).status).toBe(403)
    expect((await aluno.pedir('PUT', url, { texto: 'Nova' })).status).toBe(200)
    expect((await ver(aluno))[0].texto).toBe('Nova')
    expect((await prof.pedir('DELETE', url)).status).toBe(200)
    expect(await ver(aluno)).toEqual([])
  })
  test('vazio não entra', async () => {
    const id = await aula('A')
    expect((await aluno.pedir('POST', `/aulas/${id}/comentarios`, { texto: '  ' })).status).toBe(400)
  })
  test('de outro nível não aparece nem se mexe', async () => {
    const id = await aula('B', 2)
    await prof.pedir('POST', `/aulas/${id}/comentarios`, { texto: 'oi' })
    expect((await aluno.pedir('POST', `/aulas/${id}/comentarios`, { texto: 'x' })).status).toBe(404)
    expect((await aluno.pedir('DELETE', '/comentarios/1')).status).toBe(404)
  })
  test('post com comentários desligados recusa', async () => {
    const id = await post('Aviso', null, { aberto: false })
    expect((await aluno.pedir('POST', `/posts/${id}/comentarios`, { texto: 'x' })).status).toBe(403)
  })
})

describe('comunidade', () => {
  test('posts do nível e gerais, do mais novo para o mais antigo; filtro mantém os gerais', async () => {
    await post('Geral', null)
    await post('Do 1', 1)
    await post('Do 2', 2)
    expect(await titulos(aluno, '/posts')).toEqual(['Do 1', 'Geral'])
    expect(await titulos(prof, '/posts?nivel=2')).toEqual(['Do 2', 'Geral'])
    expect((await aluno.pedir('GET', '/posts/3')).status).toBe(404)
  })
  test('busca no título e no texto, resumo curto e contagem', async () => {
    const id = await post('Aviso', null, { texto: `Indução ${'a'.repeat(300)}` })
    await aluno.pedir('POST', `/posts/${id}/comentarios`, { texto: 'ok' })
    const [p] = (await aluno.pedir('GET', '/posts?q=inducao')).json.itens
    expect(p.resumo).toHaveLength(180)
    expect(p.comentarios).toBe(1)
  })
  test('professor publica com imagem e PDF; aluno não publica', async () => {
    const pdf = (await t.enviar(prof)).json.id
    const img = (await t.enviar(prof, 'foto.PNG', Buffer.from('\x89PNG....', 'latin1'))).json.id
    const dados = { titulo: 'Novo', texto: 'Oi', nivel_id: null, imagem_id: img, arquivo_id: pdf, comentarios_habilitados: true }
    expect((await aluno.pedir('POST', '/posts', dados)).status).toBe(403)
    const { status, json } = await prof.pedir('POST', '/posts', dados)
    expect(status).toBe(201)
    expect((await aluno.pedir('GET', `/posts/${json.id}`)).json).toMatchObject({ autor: 'prof', imagem: true, anexo: true })
    const r = await aluno.pedir('GET', `/arquivo/imagem/${json.id}`)
    expect(r.r.headers.get('content-type')).toBe('image/png')
    const trocado = await prof.pedir('POST', '/posts', { ...dados, imagem_id: pdf })
    expect(trocado.json.campos.imagem_id).toContain('imagem')
  })
})

describe('arquivos', () => {
  test('só abre para quem tem o nível', async () => {
    const { id } = (await t.enviar(prof, 'Lista ção.pdf')).json
    const m = await prof.pedir('POST', '/admin/materiais', { titulo: 'L', nivel_id: 2, arquivo_id: id })
    const url = `/arquivo/material/${m.json.id}`
    expect((await aluno.pedir('GET', url)).status).toBe(404)
    const r = await prof.pedir('GET', url)
    expect(await r.r.text()).toBe('%PDF-1.4 teste')
    expect(r.r.headers.get('content-disposition')).toContain('Lista%20%C3%A7%C3%A3o.pdf')
    expect(r.r.headers.get('cache-control')).toContain('private')
    expect((await t.navegador().pedir('GET', url)).status).toBe(401)
    expect((await prof.pedir('GET', '/arquivo/usuario/1')).status).toBe(404)
  })
  test('confere extensão e conteúdo', async () => {
    for (const [nome, dados] of [['a.html', '%PDF'], ['a.pdf', '<script>'], ['pdf', '%PDF'], ['a.svg', '<svg>'], ['a.png', '%PDF']]) {
      expect((await t.enviar(prof, nome, Buffer.from(dados))).status, nome).toBe(400)
    }
    expect((await prof.pedir('POST', '/envios', { nome: 'a.pdf', tamanho: 51 * 2 ** 20 })).json.erro).toContain('50 MB')
    expect(await q('select 1 from arquivo')).toEqual([])
  })
  test('arquivo que ninguém usou some no dia seguinte', async () => {
    await t.enviar(prof)
    await q("update arquivo set criado_em = '2026-06-01'")
    await t.enviar(prof)
    expect(await q('select 1 from arquivo')).toHaveLength(1)
  })
  test('o caminho guarda um nome legível e seguro', () => {
    expect(novoCaminho('../Lista ção (v2).PDF')).toMatch(/^envios\/[0-9a-f-]{36}\/Lista-cao-v2\.pdf$/)
    expect(novoCaminho('../..pdf')).toMatch(/\/arquivo\.pdf$/)
    expect(ehCaminho(novoCaminho(`${'é'.repeat(300)}.pdf`))).toBe(true)
  })
  test('na Vercel, entrega por endereço que vence, só depois de conferir o acesso', async () => {
    const { id } = (await t.enviar(prof)).json
    const m = await prof.pedir('POST', '/admin/materiais', { titulo: 'L', nivel_id: 2, arquivo_id: id })
    const { entregar } = t.s.arquivos
    t.s.arquivos.entregar = async (c) => new URL(`https://arquivos.test/${c}?assinatura`)
    try {
      const r = await prof.pedir('GET', `/arquivo/material/${m.json.id}`)
      expect(r.status).toBe(302)
      expect(r.r.headers.get('location')).toMatch(/^https:\/\/arquivos\.test\/envios\/.*lista\.pdf\?assinatura$/)
      expect(r.r.headers.get('cache-control')).toBe('no-store')
      expect((await aluno.pedir('GET', `/arquivo/material/${m.json.id}`)).status).toBe(404)
    } finally { t.s.arquivos.entregar = entregar }
  })
  test('aluno não envia e ninguém escolhe o caminho', async () => {
    expect((await t.enviar(aluno)).status).toBe(403)
    for (const caminho of ['../fora.pdf', 'envios/../../x.pdf', '/etc/passwd']) {
      const u = `/envios/direto?caminho=${encodeURIComponent(caminho)}`
      expect((await prof.pedir('PUT', u, Buffer.from('%PDF'))).status).toBe(400)
    }
  })
})
