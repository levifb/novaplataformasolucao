import { beforeEach, describe, expect, test } from 'vitest'
import type { Calendario, Mes } from '../../comum/tipos.ts'
import { emBrasilia, porExtenso, relativo } from '../../comum/datas.ts'
import { doisMeses, ocorrencias, proximasAulas, semanasDoMes } from '../../servidor/grade.ts'
import { montar } from './base.ts'

const t = await montar()
const { banco } = t.s
type N = Awaited<ReturnType<typeof t.entrar>>
let aluno: N, prof: N
const meet = (n: number) => `https://meet.google.com/teste-n${n}`
let sabado: number, segunda: number

const horario = async (nivel: number, dia: number, inicio: string, fim: string, rotulo = '') =>
  (await banco.q<{ id: number }>(
    `insert into horario (nivel_id, dia_semana, hora_inicio, hora_fim, rotulo, link_meet)
     values ($1, $2, $3, $4, $5, $6) returning id`, [nivel, dia, inicio, fim, rotulo, meet(nivel)]))[0].id
const avulsa = (data: string, inicio: string, fim: string) =>
  banco.q(`insert into aula_extra (nivel_id, data, hora_inicio, hora_fim) values (1, $1, $2, $3)`, [data, inicio, fim])
const cancelar = (id: number, data: string) =>
  banco.q('insert into cancelamento (horario_id, data) values ($1, $2)', [id, data])

beforeEach(async () => {
  await t.limpar()
  sabado = await horario(1, 5, '08:00', '09:40')
  segunda = await horario(1, 0, '19:20', '21:00', 'Nível 1 avançado')
  await horario(2, 2, '19:20', '21:00')
  await banco.q(`insert into recesso (descricao, inicio, fim) values ('Férias de julho', '2026-07-01', '2026-07-31')`)
  await t.conta('aluno@teste.com', {}, [1])
  await t.conta('prof@teste.com', { professor: true })
  aluno = await t.entrar('aluno@teste.com')
  prof = await t.entrar('prof@teste.com')
})

describe('grade', () => {
  const dias = async (de: string, ate: string) => (await ocorrencias(banco, [1], de, ate)).map((o) => Number(o.data.slice(8)))

  test('repete toda semana', async () => {
    expect(await dias('2026-06-12', '2026-06-30')).toEqual([13, 15, 20, 22, 27, 29])
  })
  test('recesso suspende a grade, mas não as avulsas', async () => {
    await avulsa('2026-07-06', '09:00', '10:00')
    expect(await dias('2026-07-01', '2026-07-31')).toEqual([6])
  })
  test('ordem no mesmo dia', async () => {
    await avulsa('2026-06-15', '07:00', '08:00')
    expect((await ocorrencias(banco, [1], '2026-06-15', '2026-06-15')).map((o) => o.inicio)).toEqual(['07:00', '19:20'])
  })
  test('dois meses, de hoje em diante', async () => {
    const { meses, dias } = await doisMeses(banco, [1], '2026-06-12')
    expect(meses.map((m) => [m.nome, m.ano])).toEqual([['Junho', 2026], ['Julho', 2026]])
    expect(meses[0].semanas[0][0]).toBe('2026-05-31')
    expect(dias.map((d) => d.data)).toEqual(
      ['2026-06-13', '2026-06-15', '2026-06-20', '2026-06-22', '2026-06-27', '2026-06-29'])
    expect(meses.map((m) => m.recessos.length)).toEqual([0, 1])
  })
  test('vira o ano e cobre fevereiro', async () => {
    const { meses } = await doisMeses(banco, [1], '2026-12-31')
    expect(meses.map((m) => [m.nome, m.ano])).toEqual([['Dezembro', 2026], ['Janeiro', 2027]])
    expect(semanasDoMes('2026-02-01')).toHaveLength(4)
    expect(semanasDoMes('2028-02-01').flat()).toContain('2028-02-29')
  })
  test('próxima aula', async () => {
    const proxima = (hoje: string, hora: string) => proximasAulas(banco, [1], { hoje, hora })
    expect(await proxima('2026-06-13', '07:00')).toMatchObject({ proxima: { data: '2026-06-13' }, ao_vivo: false })
    expect((await proxima('2026-06-13', '09:00')).ao_vivo).toBe(true)
    expect((await proxima('2026-06-13', '09:40')).proxima?.data).toBe('2026-06-15')
    await cancelar(segunda, '2026-06-15')
    expect((await proxima('2026-06-13', '10:00')).proxima?.data).toBe('2026-06-20')
    expect((await proximasAulas(banco, [3], { hoje: '2026-06-13', hora: '00:00' })).proxima).toBeNull()
  })
  test('datas por extenso e no fuso de Brasília', () => {
    expect(porExtenso('2026-12-28')).toBe('segunda, 28 de dezembro')
    expect(relativo('2027-01-01', '2026-12-31')).toBe('amanhã')
    expect(emBrasilia(new Date('2026-06-16T01:00:00Z'))).toEqual({ hoje: '2026-06-15', hora: '22:00' })
  })
})

describe('calendário', () => {
  const ver = async (n: N): Promise<Calendario> => (await n.pedir('GET', '/calendario')).json

  test('dias só do nível, links de todos os níveis', async () => {
    const c = await ver(aluno)
    expect(new Set(c.dias.flatMap((d) => d.aulas.map((a) => a.nivel)))).toEqual(new Set([1]))
    expect(c.horarios.map((h) => h.link_meet)).toEqual([meet(1), meet(1), meet(2)])
    expect(c.horarios[0].rotulo).toBe('Nível 1 avançado')
  })
  test('hoje é o dia de Brasília', async () => {
    t.relogio.agora = new Date('2026-06-16T01:00:00Z')
    const c = await ver(aluno)
    expect(c.hoje).toBe('2026-06-15')
    expect(c.dias[0].data).toBe('2026-06-15')
    expect(c.meses.map((m: Mes) => m.id)).toEqual(['2026-06', '2026-07'])
  })
  test('a página inicial mostra a aula acontecendo', async () => {
    t.relogio.agora = new Date('2026-06-15T23:00:00Z')
    expect((await aluno.pedir('GET', '/inicio')).json).toMatchObject({ ao_vivo: true, proxima: { link: meet(1) } })
  })
  test('cancelada aparece com o motivo, e desfazer traz de volta', async () => {
    const r = await prof.pedir('POST', '/admin/cancelamentos', { horario_id: sabado, data: '2026-06-20', motivo: 'feriado' })
    expect(r.status).toBe(201)
    const c = await ver(aluno)
    expect(c.dias.find((d) => d.data === '2026-06-20')?.aulas[0].cancelamento?.motivo).toBe('feriado')
    expect(c.cancelamentos).toEqual([])
    expect((await ver(prof)).cancelamentos).toHaveLength(1)
    expect((await aluno.pedir('DELETE', `/admin/cancelamentos/${r.json.id}`)).status).toBe(403)
    await prof.pedir('DELETE', `/admin/cancelamentos/${r.json.id}`)
    expect((await ver(aluno)).dias.find((d) => d.data === '2026-06-20')?.aulas[0].cancelamento).toBeNull()
  })
  test('não cancela em outro dia da semana nem duas vezes', async () => {
    const tentar = (data: string) => prof.pedir('POST', '/admin/cancelamentos', { horario_id: sabado, data })
    expect((await tentar('2026-06-21')).json.campos.data).toContain('(sábado)')
    await tentar('2026-06-20')
    expect((await tentar('2026-06-20')).json.campos.data).toContain('já está cancelada')
  })
})

describe('aula avulsa', () => {
  const dados = { nivel_id: 2, data: '2026-08-01', hora_inicio: '09:00', hora_fim: '10:00', link_meet: '', rotulo: '' }
  const criar = async (mais = {}) => {
    const r = await prof.pedir('POST', '/admin/extras', { ...dados, ...mais })
    return r.status === 201 ? (await prof.pedir('GET', `/admin/extras/${r.json.id}`)).json.registro : r.json
  }
  test('sem link herda o do nível', async () => {
    expect((await criar()).link_meet).toBe(meet(2))
    expect((await criar({ link_meet: 'https://meet.google.com/outro' })).link_meet).toBe('https://meet.google.com/outro')
    expect((await criar({ nivel_id: 3 })).link_meet).toBe('')
  })
  test('confere horário e link', async () => {
    expect((await criar({ hora_fim: '08:00' })).campos.hora_fim).toContain('depois do horário de início')
    expect((await criar({ link_meet: 'javascript:alert(1)' })).campos.link_meet).toBeTruthy()
    expect((await criar({ data: '2026-02-30' })).campos.data).toBeTruthy()
  })
  test('aluno não cadastra', async () => {
    expect((await aluno.pedir('POST', '/admin/extras', dados)).status).toBe(403)
  })
})
