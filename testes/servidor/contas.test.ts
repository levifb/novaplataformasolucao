import { pbkdf2Sync } from 'node:crypto'
import { beforeEach, describe, expect, test } from 'vitest'
import { MAX_FALHAS } from '../../servidor/contas.ts'
import { senhaFraca } from '../../servidor/senha.ts'
import { montar, SENHA } from './base.ts'

const t = await montar()
beforeEach(async () => {
  await t.limpar()
  await t.conta('ana@teste.com', { nome: 'Ana' }, [1])
})
const chaveDe = (corpo: string) => /\/senha\/nova\/(\S+)/.exec(corpo)![1]

describe('login', () => {
  test('entra com email, sem ligar para maiúscula', async () => {
    const n = await t.entrar('Ana@Teste.com')
    expect((await n.pedir('GET', '/eu')).json).toMatchObject({ nome: 'Ana', professor: false, niveis: [{ numero: 1 }] })
  })
  test('cookie não é lido por script nem vai de outro site', async () => {
    const r = await t.navegador().pedir('POST', '/entrar', { email: 'ana@teste.com', senha: SENHA })
    expect(r.r.headers.get('set-cookie')).toMatch(/HttpOnly.*SameSite=Lax/)
  })
  test('senha errada e email inexistente respondem igual', async () => {
    const n = t.navegador()
    const a = await n.pedir('POST', '/entrar', { email: 'ana@teste.com', senha: 'errada' })
    const b = await n.pedir('POST', '/entrar', { email: 'ninguem@teste.com', senha: 'errada' })
    expect([a.status, a.json]).toEqual([b.status, b.json])
    expect(a.json.erro).toBe('Email ou senha incorretos.')
  })
  test('10 erros bloqueiam por 15 minutos', async () => {
    const n = t.navegador()
    for (let i = 0; i < MAX_FALHAS; i++) await n.pedir('POST', '/entrar', { email: 'ana@teste.com', senha: 'x' })
    expect((await n.pedir('POST', '/entrar', { email: 'ana@teste.com', senha: SENHA })).status).toBe(429)
    t.relogio.agora = new Date(t.relogio.agora.getTime() + 15 * 60_000 + 1000)
    expect((await n.pedir('POST', '/entrar', { email: 'ana@teste.com', senha: SENHA })).status).toBe(200)
  })
  test('um acerto zera a contagem', async () => {
    const n = t.navegador()
    const tentar = (senha: string) => n.pedir('POST', '/entrar', { email: 'ana@teste.com', senha })
    for (let i = 0; i < MAX_FALHAS - 1; i++) await tentar('x')
    await tentar(SENHA)
    await tentar('x')
    expect((await tentar(SENHA)).status).toBe(200)
  })
  test('conta desativada perde o acesso na hora', async () => {
    const n = await t.entrar('ana@teste.com')
    await t.s.banco.q('update usuario set ativo = false')
    expect((await n.pedir('GET', '/eu')).status).toBe(401)
    await expect(t.entrar('ana@teste.com')).rejects.toThrow()
  })
  test('senha trazida do Django funciona e troca de formato', async () => {
    const antiga = `pbkdf2_sha256$1000$sal$${pbkdf2Sync('velha-Senha1', 'sal', 1000, 32, 'sha256').toString('base64')}`
    await t.conta('antigo@teste.com', { senha: antiga })
    await expect(t.entrar('antigo@teste.com', 'outra')).rejects.toThrow()
    await t.entrar('antigo@teste.com', 'velha-Senha1')
    const [{ senha }] = await t.s.banco.q<{ senha: string }>("select senha from usuario where nome = 'antigo'")
    expect(senha).toMatch(/^scrypt\$/)
    await t.entrar('antigo@teste.com', 'velha-Senha1')
  })
})

describe('sessão', () => {
  test('vale 14 dias e se renova com o uso', async () => {
    const n = await t.entrar('ana@teste.com')
    const passar = (dias: number) => { t.relogio.agora = new Date(t.relogio.agora.getTime() + dias * 86_400_000) }
    passar(10)
    expect((await n.pedir('GET', '/eu')).status).toBe(200)
    passar(10)
    expect((await n.pedir('GET', '/eu')).status).toBe(200)
    passar(15)
    expect((await n.pedir('GET', '/eu')).status).toBe(401)
  })
  test('sair invalida o cookie', async () => {
    const n = await t.entrar('ana@teste.com')
    const { cookie } = n
    await n.pedir('POST', '/sair')
    n.cookie = cookie
    expect((await n.pedir('GET', '/eu')).status).toBe(401)
  })
  test('pedido vindo de outro site é recusado', async () => {
    const n = await t.entrar('ana@teste.com')
    expect((await n.pedir('POST', '/sair', {}, { origin: 'https://mal.example' })).status).toBe(403)
    expect((await n.pedir('POST', '/sair', {}, { origin: 'http://localhost' })).status).toBe(200)
  })
})

describe('senha esquecida', () => {
  test('o link troca a senha uma vez só e derruba as sessões', async () => {
    const aberta = await t.entrar('ana@teste.com')
    const n = t.navegador()
    await n.pedir('POST', '/senha/pedir', { email: 'ana@teste.com' })
    const chave = chaveDe(t.cartas[0].corpo)
    expect((await n.pedir('GET', `/senha/${chave}`)).status).toBe(200)
    expect((await n.pedir('POST', `/senha/${chave}`, { senha: 'curta' })).json.campos.senha).toContain('8 caracteres')
    expect((await n.pedir('POST', `/senha/${chave}`, { senha: 'Outra#senha2026' })).status).toBe(200)
    expect((await aberta.pedir('GET', '/eu')).status).toBe(401)
    await t.entrar('ana@teste.com', 'Outra#senha2026')
    expect((await n.pedir('GET', `/senha/${chave}`)).status).toBe(404)
  })
  test('não revela quem tem conta', async () => {
    const n = t.navegador()
    const a = await n.pedir('POST', '/senha/pedir', { email: 'ana@teste.com' })
    const b = await n.pedir('POST', '/senha/pedir', { email: 'ninguem@teste.com' })
    expect([a.status, a.json]).toEqual([b.status, b.json])
    expect(t.cartas).toHaveLength(1)
  })
  test('o link vence em 3 dias', async () => {
    const n = t.navegador()
    await n.pedir('POST', '/senha/pedir', { email: 'ana@teste.com' })
    t.relogio.agora = new Date(t.relogio.agora.getTime() + 3 * 86_400_000 + 1000)
    expect((await n.pedir('GET', `/senha/${chaveDe(t.cartas[0].corpo)}`)).status).toBe(404)
  })
  test('sem envio de email ligado, avisa', async () => {
    t.correio.ligado = false
    expect((await t.navegador().pedir('POST', '/senha/pedir', { email: 'ana@teste.com' })).json).toEqual({ correio: false })
  })
  test('recusa senhas fáceis', () => {
    expect(senhaFraca('1234567890')).toBeTruthy()
    expect(senhaFraca('senha123')).toBeTruthy()
    expect(senhaFraca('marianasouza1', ['mariana'])).toBeTruthy()
    expect(senhaFraca('Teste#2026ok', ['ana'])).toBeNull()
  })
})
