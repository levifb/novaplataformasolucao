import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Eu, Nivel } from '../comum/tipos.ts'
import { um, type Banco } from './banco.ts'
import { boasVindas, trocaDeSenha, type Correio } from './emails.ts'
import type { Arquivos } from './arquivos.ts'
import { Falha, proibido } from './falha.ts'
import { cifrar, confere, ehAntiga, novaChave, resumo, senhaFraca } from './senha.ts'

export interface Servicos {
  banco: Banco
  arquivos: Arquivos
  correio: Correio
  agora: () => Date
  /** Endereço público, usado nos links de senha. */
  site: string
  seguro: boolean
}
export type Ambiente = { Variables: { s: Servicos; eu: Eu } }
export type Ctx = Context<Ambiente>

const COOKIE = 'sessao'
const DIA = 86_400_000
const SESSAO_DIAS = 14
const LINK_DIAS = 3
export const MAX_FALHAS = 10
const MAX_PEDIDOS_DE_SENHA = 5
const ESPERA = 15 * 60_000

export interface Conta {
  id: number; email: string; senha: string; nome: string
  perfil: 'aluno' | 'assinante'; professor: boolean; admin: boolean; ativo: boolean
}

// A Vercel escreve este cabeçalho; o que o cliente mandar é descartado.
const ipDe = (c: Ctx) => c.req.header('x-real-ip') ?? 'local'

function gravarCookie(c: Ctx, chave: string) {
  setCookie(c, COOKIE, chave, {
    httpOnly: true, secure: c.var.s.seguro, sameSite: 'Lax', path: '/', maxAge: SESSAO_DIAS * 86_400,
  })
}

/** Lê a sessão, sem barrar ninguém. */
async function quemE(c: Ctx): Promise<Eu | null> {
  const chave = getCookie(c, COOKIE)
  if (!chave) return null
  const { banco, agora, arquivos } = c.var.s
  const u = await um<Conta & { expira: string; niveis: Nivel[] }>(banco,
    `select u.*, s.expira_em::text as expira,
            coalesce((select json_agg(json_build_object('id', n.id, 'numero', n.numero, 'nome', n.nome) order by n.numero)
                      from nivel n where u.professor or exists (
                        select 1 from usuario_nivel x where x.usuario_id = u.id and x.nivel_id = n.id)), '[]') as niveis
     from sessao s join usuario u on u.id = s.usuario_id
     where s.chave = $1 and s.expira_em > $2 and u.ativo`, [resumo(chave), agora().toISOString()])
  if (!u) return null

  // Renova no máximo uma vez por dia, para não gravar no banco a cada clique.
  if (new Date(u.expira).getTime() - agora().getTime() < (SESSAO_DIAS - 1) * DIA) {
    await banco.q('update sessao set expira_em = $2 where chave = $1',
      [resumo(chave), new Date(agora().getTime() + SESSAO_DIAS * DIA).toISOString()])
    gravarCookie(c, chave)
  }
  return {
    id: u.id, email: u.email, nome: u.nome || u.email, professor: u.professor, admin: u.admin,
    acesso: podeVerConteudo(u), niveis: podeVerConteudo(u) ? u.niveis : [], envio: arquivos.modo,
  }
}

/** Alunos do curso e professores. Quando houver venda, é aqui que a assinatura entra. */
const podeVerConteudo = (u: Conta) => u.professor || u.perfil === 'aluno'

/** `null` são todos os níveis. */
export const niveisDe = (eu: Eu) => (eu.professor ? null : eu.niveis.map((n) => n.id))

/** Tudo que vem depois deste middleware exige login e acesso ao conteúdo. */
export const portaria: MiddlewareHandler<Ambiente> = async (c, next) => {
  const eu = await quemE(c)
  if (!eu) throw new Falha(401, 'Entre para continuar.')
  if (!eu.acesso && !['/api/eu', '/api/sair'].includes(c.req.path)) {
    throw new Falha(403, 'A área de assinantes ainda não abriu.')
  }
  c.set('eu', eu)
  await next()
}
export const soProfessor: MiddlewareHandler<Ambiente> = async (c, next) => {
  if (!c.var.eu.professor) throw proibido()
  await next()
}
export const soAdmin: MiddlewareHandler<Ambiente> = async (c, next) => {
  if (!c.var.eu.admin) throw proibido()
  await next()
}

async function contarTentativas(c: Ctx, ip: string) {
  const { banco, agora } = c.var.s
  const desde = new Date(agora().getTime() - ESPERA).toISOString()
  const [{ n }] = await banco.q<{ n: number }>(
    'select count(*)::int as n from tentativa where ip = $1 and em > $2', [ip, desde])
  return n
}
const anotarTentativa = (c: Ctx, ip: string) =>
  c.var.s.banco.q('insert into tentativa (ip, em) values ($1, $2)', [ip, c.var.s.agora().toISOString()])

const contaPorEmail = (banco: Banco, email: string) =>
  um<Conta>(banco, 'select * from usuario where lower(email) = lower($1) and ativo', [email.trim()])

async function abrirSessao(c: Ctx, conta: Conta) {
  const { banco, agora } = c.var.s
  const chave = novaChave()
  const hoje = agora()
  await banco.lote([
    ['delete from sessao where expira_em < $1', [hoje.toISOString()]],
    ['delete from chave_senha where expira_em < $1', [hoje.toISOString()]],
    ['delete from tentativa where em < $1', [new Date(hoje.getTime() - DIA).toISOString()]],
    ['insert into sessao (chave, usuario_id, expira_em) values ($1, $2, $3)',
      [resumo(chave), conta.id, new Date(hoje.getTime() + SESSAO_DIAS * DIA).toISOString()]],
    ['update usuario set ultimo_login = $2 where id = $1', [conta.id, hoje.toISOString()]],
  ])
  gravarCookie(c, chave)
}

export async function entrar(c: Ctx, email: string, senha: string) {
  const { banco } = c.var.s
  const ip = ipDe(c)
  if (await contarTentativas(c, ip) >= MAX_FALHAS) {
    throw new Falha(429, 'Muitas tentativas de login. Espere 15 minutos ou use "Esqueci minha senha".')
  }
  const conta = await contaPorEmail(banco, email)
  if (!(await confere(senha, conta?.senha ?? '')) || !conta) {
    await anotarTentativa(c, ip)
    throw new Falha(400, 'Email ou senha incorretos.')
  }
  await banco.q('delete from tentativa where ip = $1', [ip])
  if (ehAntiga(conta.senha)) {
    await banco.q('update usuario set senha = $2 where id = $1', [conta.id, await cifrar(senha)])
  }
  await abrirSessao(c, conta)
}

export async function sair(c: Ctx) {
  const chave = getCookie(c, COOKIE)
  if (chave) await c.var.s.banco.q('delete from sessao where chave = $1', [resumo(chave)])
  deleteCookie(c, COOKIE, { path: '/', secure: c.var.s.seguro })
}

export async function criarLink({ banco, agora, site }: Servicos, usuario: number) {
  const chave = novaChave()
  await banco.q('insert into chave_senha (chave, usuario_id, expira_em) values ($1, $2, $3)',
    [resumo(chave), usuario, new Date(agora().getTime() + LINK_DIAS * DIA).toISOString()])
  return `${site}/senha/nova/${chave}`
}

/** Responde igual para email que existe e que não existe. */
export async function pedirSenha(c: Ctx, email: string) {
  const { s } = c.var
  const ip = `senha:${ipDe(c)}`
  const pedidos = await contarTentativas(c, ip)
  await anotarTentativa(c, ip)
  if (!s.correio.ligado || pedidos >= MAX_PEDIDOS_DE_SENHA) return
  const conta = await contaPorEmail(s.banco, email)
  if (!conta) return
  const m = trocaDeSenha(conta.nome, await criarLink(s, conta.id))
  await s.correio.enviar(conta.email, m.assunto, m.corpo)
}

const donoDaChave = ({ banco, agora }: Servicos, chave: string) => um<Conta>(banco,
  `select u.* from chave_senha k join usuario u on u.id = k.usuario_id
   where k.chave = $1 and k.expira_em > $2 and u.ativo`, [resumo(chave), agora().toISOString()])

export async function chaveVale(c: Ctx, chave: string) {
  if (!(await donoDaChave(c.var.s, chave))) {
    throw new Falha(404, 'Este link já foi usado ou passou do prazo.')
  }
}

export async function trocarSenha(c: Ctx, chave: string, senha: string) {
  const { s } = c.var
  const conta = await donoDaChave(s, chave)
  if (!conta) throw new Falha(404, 'Este link já foi usado ou passou do prazo.')
  const fraca = senhaFraca(senha, [conta.nome, conta.email.split('@')[0]])
  if (fraca) throw new Falha(400, fraca, { senha: fraca })
  await gravarSenha(s.banco, conta.id, senha)
}

/** Derruba as sessões abertas e os links pendentes. */
export async function gravarSenha(banco: Banco, usuario: number, senha: string) {
  await banco.lote([
    ['update usuario set senha = $2 where id = $1', [usuario, await cifrar(senha)]],
    ['delete from chave_senha where usuario_id = $1', [usuario]],
    ['delete from sessao where usuario_id = $1', [usuario]],
  ])
}

export async function darBoasVindas(s: Servicos, id: number, nome: string, email: string) {
  const link = await criarLink(s, id)
  const m = boasVindas(nome, link, s.site)
  return { link, enviado: await s.correio.enviar(email, m.assunto, m.corpo) }
}
