import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import { importar } from '../../scripts/importar.ts'
import { cifrar } from '../../servidor/senha.ts'
import { montar, SENHA } from './base.ts'

const t = await montar()

/** Pasta no formato da plataforma original. */
async function antiga() {
  const pasta = mkdtempSync(join(tmpdir(), 'antiga-'))
  mkdirSync(join(pasta, 'media/aulas'), { recursive: true })
  writeFileSync(join(pasta, 'media/aulas/resolvida.pdf'), '%PDF-1.4 resolvida')
  const db = new DatabaseSync(join(pasta, 'db.sqlite3'))
  const tabela = (nome: string, colunas: string, ...linhas: unknown[][]) => {
    db.exec(`create table ${nome} (${colunas})`)
    for (const l of linhas) db.prepare(`insert into ${nome} values (${l.map(() => '?')})`).run(...l as string[])
  }
  const senha = await cifrar(SENHA)
  const horas = 'hora_inicio, hora_fim, rotulo, link_meet, nivel_id'
  tabela('core_nivel', 'id, numero, nome, descricao', [1, 1, 'Nível 1', ''], [2, 2, 'Nível 2', ''])
  tabela('core_aluno', 'id, password, last_login, is_superuser, is_staff, is_active, date_joined, email, first_name, last_name',
    [4, senha, null, 0, 0, 1, '2026-01-02 10:00:00.123', 'aluna@antiga.com', 'Aluna', 'Silva'],
    [9, senha, null, 1, 1, 1, '2026-01-01 10:00:00', 'chefe@antiga.com', 'Chefe', ''])
  tabela('core_aluno_niveis', 'id, aluno_id, nivel_id', [1, 4, 2])
  tabela('core_aula', 'id, titulo, data, material, link_gravacao, nivel_id',
    [7, 'Grafos', '2026-02-03', 'aulas/resolvida.pdf', '', 2])
  tabela('core_comentarioaula', 'id, texto, criado_em, aula_id, autor_id', [1, 'dúvida', '2026-02-04 01:30:00', 7, 4])
  tabela('core_material', 'id, titulo, descricao, arquivo, criado_em, nivel_id',
    [1, 'Sumiu', '', 'materiais/nada.pdf', '2026-02-01 10:00:00', 1],
    [2, 'Fora da pasta', '', '../db.sqlite3', '2026-02-01 10:00:00', 1])
  tabela('core_horarioaula', `id, dia_semana, ${horas}`, [3, 5, '08:00:00', '09:40:00', '', 'https://meet.test/a', 1])
  tabela('core_aulaextra', `id, data, ${horas}`, [21, '2026-03-01', '09:00:00', '10:00:00', '', '', 1])
  tabela('core_aulacancelada', 'id, data, horario_id, motivo', [1, '2026-03-07', 3, 'feriado'])
  tabela('core_recesso', 'id, descricao, inicio, fim', [1, 'Férias', '2026-07-01', '2026-07-31'])
  tabela('comunidade_post', 'id, titulo, texto, criado_em, autor_id, nivel_id, arquivo, imagem, comentarios_habilitados',
    [5, 'Aviso', 'oi', '2026-02-02 10:00:00', 9, null, '', '', 0])
  tabela('comunidade_comentario', 'id, texto, criado_em, autor_id, post_id', [1, 'ok', '2026-02-02 12:00:00', 4, 5])
  db.close()
  return pasta
}

test('traz tudo com os mesmos ids e senhas, sem mandar email', async () => {
  const pasta = await antiga()
  const { contagem, faltando } = await importar(t.s.banco, t.s.arquivos, pasta)
  expect(contagem).toMatchObject({ usuario: 2, aula: 1, comentario: 2, horario: 1, aula_extra: 1, arquivo: 1 })
  expect(faltando).toEqual(['materiais/nada.pdf', '../db.sqlite3'])
  expect(t.cartas).toEqual([])

  const aluna = await t.entrar('aluna@antiga.com')
  const aula = (await aluna.pedir('GET', '/aulas/7')).json
  expect(aula).toMatchObject({ titulo: 'Grafos', material: true })
  expect(aula.comentarios[0].criado_em).toBe('2026-02-04T01:30:00Z')
  expect(await (await aluna.pedir('GET', '/arquivo/aula/7')).r.text()).toBe('%PDF-1.4 resolvida')
  expect((await aluna.pedir('GET', '/posts/5')).json).toMatchObject({ aberto: false, autor: 'Chefe', professor: true })

  // O próximo cadastro não pode repetir um id importado.
  const chefe = await t.entrar('chefe@antiga.com')
  const nova = await chefe.pedir('POST', '/admin/aulas', { titulo: 'N', nivel_id: 1, data: '2026-03-01' })
  expect(nova.json.id).toBe(8)

  await expect(importar(t.s.banco, t.s.arquivos, pasta)).rejects.toThrow('já tem contas')
  await importar(t.s.banco, t.s.arquivos, pasta, true)
  expect(await t.s.banco.q('select id from aula')).toEqual([{ id: 7 }])
})
