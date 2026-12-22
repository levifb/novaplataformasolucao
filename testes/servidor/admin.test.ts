import { beforeEach, describe, expect, test } from 'vitest'
import { RECURSOS, type NomeRecurso } from '../../comum/recursos.ts'
import { montar, SENHA } from './base.ts'

const t = await montar()
const { banco } = t.s
type N = Awaited<ReturnType<typeof t.entrar>>
let chefe: N, prof: N, idChefe: number, idProf: number
beforeEach(async () => {
  await t.limpar()
  idChefe = await t.conta('chefe@teste.com', { professor: true, admin: true })
  idProf = await t.conta('prof@teste.com', { professor: true })
  chefe = await t.entrar('chefe@teste.com')
  prof = await t.entrar('prof@teste.com')
})
const novo = { nome: 'Lia', sobrenome: '', email: 'lia@teste.com', niveis: [1, 3], perfil: 'aluno', ativo: true }
const lista = async (n: N, r: string, q = '') => (await n.pedir('GET', `/admin/${r}?q=${encodeURIComponent(q)}`)).json.itens

describe('permissões', () => {
  test('professor cuida do conteúdo; contas, níveis e posts são do superusuário', async () => {
    for (const [nome, r] of Object.entries(RECURSOS)) {
      const restrito = 'restrito' in r && r.restrito
      expect((await prof.pedir('GET', `/admin/${nome}`)).status, nome).toBe(restrito ? 403 : 200)
      expect((await chefe.pedir('GET', `/admin/${nome}`)).status, nome).toBe(200)
    }
    expect((await prof.pedir('POST', '/admin/alunos', novo)).status).toBe(403)
    expect((await prof.pedir('POST', `/admin/professores/${idProf}/link`)).status).toBe(403)
    expect((await prof.pedir('PUT', `/admin/professores/${idProf}`, { nome: 'x', email: 'x@x.com', ativo: true, admin: true })).status).toBe(403)
    expect((await chefe.pedir('GET', '/admin/sessao')).status).toBe(404)
  })
  test('aluno não entra', async () => {
    await t.conta('a@teste.com', {}, [1])
    const a = await t.entrar('a@teste.com')
    for (const nome of Object.keys(RECURSOS)) expect((await a.pedir('GET', `/admin/${nome}`)).status).toBe(403)
  })
  test('professor modera comentários de aula, não os da comunidade', async () => {
    await banco.q("insert into aula (titulo, nivel_id, data) values ('A', 1, '2026-01-01')")
    await banco.q("insert into post (titulo, texto, autor_id) values ('P', 'x', $1)", [idChefe])
    await banco.q("insert into comentario (aula_id, autor_id, texto) values (1, $1, 'na aula')", [idChefe])
    await banco.q("insert into comentario (post_id, autor_id, texto) values (1, $1, 'no post')", [idChefe])
    expect(await lista(prof, 'comentarios')).toHaveLength(1)
    expect(await lista(chefe, 'comentarios')).toHaveLength(2)
    expect((await prof.pedir('PUT', '/admin/comentarios/1', { texto: 'ok' })).status).toBe(200)
    expect((await prof.pedir('DELETE', '/admin/comentarios/2')).status).toBe(404)
    expect((await chefe.pedir('DELETE', '/admin/comentarios/2')).status).toBe(200)
  })
})

describe('contas', () => {
  test('aluno novo recebe boas-vindas com link que cria a senha', async () => {
    const r = await chefe.pedir('POST', '/admin/alunos', novo)
    expect(r.json.enviado).toBe(true)
    expect(t.cartas[0]).toMatchObject({ para: 'lia@teste.com', assunto: expect.stringContaining('Bem-vindo') })
    expect(t.cartas[0].corpo).toContain('Olá, Lia!')
    const chave = r.json.link.split('/').at(-1)
    expect(t.cartas[0].corpo).toContain(chave)
    await t.navegador().pedir('POST', `/senha/${chave}`, { senha: 'Nova#senha26' })
    const n = await t.entrar('lia@teste.com', 'Nova#senha26')
    expect((await n.pedir('GET', '/eu')).json.niveis.map((x: { numero: number }) => x.numero)).toEqual([1, 3])
  })
  test('professor e assinante não recebem; editar não reenvia', async () => {
    await chefe.pedir('POST', '/admin/alunos', { ...novo, perfil: 'assinante' })
    await chefe.pedir('POST', '/admin/professores', { nome: 'P', email: 'p@teste.com', ativo: true })
    const [{ id }] = await lista(chefe, 'alunos')
    await chefe.pedir('PUT', `/admin/alunos/${id}`, { ...novo, nome: 'Lia Clara' })
    expect(t.cartas).toEqual([])
  })
  test('sem email ligado, o link volta para o superusuário mandar', async () => {
    t.correio.ligado = false
    const r = await chefe.pedir('POST', '/admin/alunos', novo)
    expect(r.json).toMatchObject({ enviado: false, link: expect.stringContaining('https://curso.test/senha/nova/') })
    const outro = await chefe.pedir('POST', `/admin/alunos/${r.json.id}/link`)
    expect((await t.navegador().pedir('GET', `/senha/${outro.json.link.split('/').at(-1)}`)).status).toBe(200)
  })
  test('alunos e professores ficam em listas separadas', async () => {
    await chefe.pedir('POST', '/admin/alunos', novo)
    expect((await lista(chefe, 'alunos')).map((x: { titulo: string }) => x.titulo)).toEqual(['Lia'])
    expect(await lista(chefe, 'professores')).toHaveLength(2)
    expect((await chefe.pedir('GET', `/admin/alunos/${idProf}`)).status).toBe(404)
    expect((await lista(chefe, 'alunos', 'nivel 3'))[0].detalhe).toBe('lia@teste.com, Nível 1 e Nível 3')
  })
  test('professor criado aqui já entra e gerencia aulas', async () => {
    await chefe.pedir('POST', '/admin/professores', { nome: 'P', email: 'p@teste.com', senha: SENHA, ativo: true })
    const p = await t.entrar('p@teste.com')
    expect((await p.pedir('GET', '/admin/aulas')).status).toBe(200)
    expect((await p.pedir('GET', '/admin/alunos')).status).toBe(403)
  })
  test('email repetido, inválido e senha fraca', async () => {
    const erro = async (m: object) => (await chefe.pedir('POST', '/admin/alunos', { ...novo, ...m })).json.campos
    expect((await erro({ email: 'PROF@teste.com' })).email).toContain('Já existe')
    expect((await erro({ email: 'lia' })).email).toBeTruthy()
    expect((await erro({ senha: '12345678' })).senha).toBeTruthy()
    expect((await erro({ nome: '' })).nome).toBe('Preencha este campo.')
  })
  test('ninguém tira o próprio acesso', async () => {
    const eu = { nome: 'Chefe', email: 'chefe@teste.com', ativo: true, admin: true }
    expect((await chefe.pedir('PUT', `/admin/professores/${idChefe}`, { ...eu, admin: false })).status).toBe(400)
    expect((await chefe.pedir('PUT', `/admin/professores/${idChefe}`, { ...eu, ativo: false })).status).toBe(400)
    expect((await chefe.pedir('DELETE', `/admin/professores/${idChefe}`)).status).toBe(409)
    expect((await chefe.pedir('PUT', `/admin/professores/${idChefe}`, eu)).status).toBe(200)
  })
})

describe('conteúdo', () => {
  const caminhos = async () => (await banco.q<{ caminho: string }>('select caminho from arquivo')).map((a) => a.caminho)

  test('cria, abre, edita e apaga em todos os recursos', async () => {
    const pdf = (await t.enviar(prof)).json.id
    const horas = { hora_inicio: '09:00', hora_fim: '10:00', rotulo: '', link_meet: '' }
    const exemplos: Partial<Record<NomeRecurso, object>> = {
      aulas: { titulo: 'A', data: '2026-06-01', nivel_id: 1, link_gravacao: '', material_id: null },
      materiais: { titulo: 'M', nivel_id: 1, descricao: '', arquivo_id: pdf },
      horarios: { nivel_id: 1, dia_semana: 2, ...horas },
      extras: { nivel_id: 1, data: '2026-06-01', ...horas, link_meet: 'https://meet.test/x' },
      recessos: { descricao: 'R', inicio: '2026-06-01', fim: '2026-06-02' },
      niveis: { numero: 4, nome: 'Nível U', descricao: '' },
    }
    for (const [nome, dados] of Object.entries(exemplos)) {
      const { status, json } = await chefe.pedir('POST', `/admin/${nome}`, dados)
      expect(status, nome).toBe(201)
      const url = `/admin/${nome}/${json.id}`
      const { registro } = (await chefe.pedir('GET', url)).json
      expect(registro, nome).toEqual(dados)
      expect((await chefe.pedir('PUT', url, registro)).status, nome).toBe(200)
      expect(await lista(chefe, nome), nome).not.toHaveLength(0)
      expect((await chefe.pedir('DELETE', url)).status, nome).toBe(200)
      expect((await chefe.pedir('GET', url)).status, nome).toBe(404)
    }
  })
  test('trocar ou apagar o PDF limpa o armazenamento', async () => {
    const a = (await t.enviar(prof)).json.id
    const dados = { titulo: 'M', nivel_id: 1, arquivo_id: a }
    const { id } = (await prof.pedir('POST', '/admin/materiais', dados)).json
    const [velho] = await caminhos()
    const b = (await t.enviar(prof)).json.id
    await prof.pedir('PUT', `/admin/materiais/${id}`, { ...dados, arquivo_id: b })
    expect(await caminhos()).toHaveLength(1)
    expect(await t.s.arquivos.espiar(velho)).toBeNull()
    await prof.pedir('DELETE', `/admin/materiais/${id}`)
    expect(await caminhos()).toEqual([])
  })
  test('material exige PDF', async () => {
    expect((await prof.pedir('POST', '/admin/materiais', { titulo: 'M', nivel_id: 1 })).json.campos.arquivo_id).toBeTruthy()
  })
  test('nível em uso não é apagado', async () => {
    await banco.q("insert into aula (titulo, nivel_id, data) values ('A', 1, '2026-01-01')")
    const r = await chefe.pedir('DELETE', '/admin/niveis/1')
    expect(r.status).toBe(409)
    expect(r.json.erro).toContain('neste nível')
  })
  test('recesso ao contrário', async () => {
    const r = await prof.pedir('POST', '/admin/recessos', { descricao: 'R', inicio: '2026-06-02', fim: '2026-06-01' })
    expect(r.json.campos.fim).toBeTruthy()
  })
})
