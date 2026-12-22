import type { ArquivoEnviado, Eu, ItemAdmin, Pagina, Registro, Valor } from '../comum/tipos.ts'
import { recurso, type Campo, type NomeRecurso, type Recurso } from '../comum/recursos.ts'
import { DIAS, dataValida, diaDaSemana } from '../comum/datas.ts'
import { hm, um, type Banco } from './banco.ts'
import { criarLink, darBoasVindas, gravarSenha, type Servicos } from './contas.ts'
import { Falha, naoAchei, proibido } from './falha.ts'
import { senhaFraca } from './senha.ts'

const POR_PAGINA = 20
const MAX_ID = 2 ** 31 - 1
export const ehId = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX_ID

const br = (coluna: string) => `to_char(${coluna}, 'DD/MM/YYYY')`
const dia = `(array['${DIAS.join("','")}'])[h.dia_semana + 1]`
const aula = `coalesce(nullif(h.rotulo, ''), n.nome) || ', ' || ${dia} || ' às ' || ${hm('h.hora_inicio')}`
const pessoa = `trim(u.nome || ' ' || u.sobrenome)`
const conta = (extra: string) => `u.email || ${extra} || case when u.ativo then '' else ', conta desativada' end`

/** Como cada item aparece na lista: título, detalhe e posição. */
const LISTAS: Record<NomeRecurso, string> = {
  aulas: `select a.id, a.titulo, n.nome || ', ' || ${br('a.data')}
            || case when a.link_gravacao <> '' then ', gravação' else '' end
            || case when a.material_id is not null then ', material resolvido' else '' end as detalhe,
            row_number() over (order by a.data desc, a.id desc) as ordem
          from aula a join nivel n on n.id = a.nivel_id`,
  materiais: `select m.id, m.titulo, n.nome || ', ' || ${br("(m.criado_em at time zone 'America/Sao_Paulo')")} as detalhe,
            row_number() over (order by m.criado_em desc, m.id desc) as ordem
          from material m join nivel n on n.id = m.nivel_id`,
  horarios: `select h.id, ${aula} as titulo, n.nome || ', até ' || ${hm('h.hora_fim')}
            || case when h.link_meet = '' then ', sem link do Meet' else '' end as detalhe,
            row_number() over (order by n.numero, h.dia_semana, h.hora_inicio) as ordem
          from horario h join nivel n on n.id = h.nivel_id`,
  extras: `select e.id, coalesce(nullif(e.rotulo, ''), n.nome) as titulo,
            ${br('e.data')} || ', ' || ${hm('e.hora_inicio')} || ' às ' || ${hm('e.hora_fim')} || ', ' || n.nome as detalhe,
            row_number() over (order by e.data desc, e.hora_inicio) as ordem
          from aula_extra e join nivel n on n.id = e.nivel_id`,
  cancelamentos: `select c.id, ${aula} as titulo,
            ${br('c.data')} || case when c.motivo <> '' then '. Motivo: ' || c.motivo else '' end as detalhe,
            row_number() over (order by c.data desc, c.id) as ordem
          from cancelamento c join horario h on h.id = c.horario_id join nivel n on n.id = h.nivel_id`,
  recessos: `select id, descricao as titulo, 'de ' || ${br('inicio')} || ' a ' || ${br('fim')} as detalhe,
            row_number() over (order by inicio desc) as ordem from recesso`,
  comentarios: `select c.id, c.texto as titulo, ${pessoa} || ', em "' || coalesce(a.titulo, p.titulo) || '"' as detalhe,
            row_number() over (order by c.criado_em desc, c.id desc) as ordem
          from comentario c join usuario u on u.id = c.autor_id
          left join aula a on a.id = c.aula_id left join post p on p.id = c.post_id
          where $2::bool or c.aula_id is not null`,
  posts: `select p.id, p.titulo, ${pessoa} || ', ' || coalesce(n.nome, 'todos os níveis') as detalhe,
            row_number() over (order by p.criado_em desc, p.id desc) as ordem
          from post p join usuario u on u.id = p.autor_id left join nivel n on n.id = p.nivel_id`,
  alunos: `select u.id, ${pessoa} as titulo, ${conta(`', ' || case when u.perfil = 'assinante' then 'assinante' else
            coalesce((select string_agg(n.nome, ' e ' order by n.numero) from usuario_nivel x
                      join nivel n on n.id = x.nivel_id where x.usuario_id = u.id), 'sem nível') end`)} as detalhe,
            row_number() over (order by sem_acento(u.nome), u.email) as ordem
          from usuario u where not u.professor`,
  professores: `select u.id, ${pessoa} as titulo, ${conta(`case when u.admin then ', superusuário' else '' end`)} as detalhe,
            row_number() over (order by sem_acento(u.nome), u.email) as ordem
          from usuario u where u.professor`,
  niveis: `select id, nome as titulo, descricao as detalhe, numero::bigint as ordem from nivel`,
}

/** Linhas da tabela que o recurso enxerga. */
function escopo(nome: NomeRecurso, eu: Eu) {
  if (nome === 'alunos') return 'not professor'
  if (nome === 'professores') return 'professor'
  if (nome === 'comentarios' && !eu.admin) return 'aula_id is not null'
  return 'true'
}

export function conferirAcesso(nome: NomeRecurso, eu: Eu) {
  if (!eu.professor || (recurso(nome).restrito && !eu.admin)) throw proibido()
}

export async function listar(banco: Banco, eu: Eu, nome: NomeRecurso, busca: string, pagina: number) {
  const linhas = await banco.q<ItemAdmin & { total: number }>(
    `select id, titulo, detalhe, count(*) over ()::int as total from (${LISTAS[nome]}) t
     where $2::bool is not null and position(sem_acento($1) in sem_acento(titulo || ' ' || detalhe)) > 0
     order by ordem limit ${POR_PAGINA} offset $3::int`, [busca, eu.admin, (pagina - 1) * POR_PAGINA])
  const paginas = Math.max(1, Math.ceil((linhas[0]?.total ?? 0) / POR_PAGINA))
  return {
    itens: linhas.map(({ id, titulo, detalhe }) => ({ id, titulo, detalhe })), pagina, paginas,
  } satisfies Pagina<ItemAdmin>
}

const colunas = (r: Recurso) => r.campos.filter((c) => c.tipo !== 'niveis' && c.tipo !== 'senha')
const leitura = (c: Campo) =>
  c.tipo === 'data' ? `${c.nome}::text` : c.tipo === 'hora' ? `${hm(c.nome)} as ${c.nome}` : c.nome

export async function abrir(banco: Banco, eu: Eu, nome: NomeRecurso, id: number) {
  const r = recurso(nome)
  const linha = await um<Registro>(banco,
    `select ${colunas(r).map(leitura).join(', ')} from ${r.tabela} where id = $1 and ${escopo(nome, eu)}`, [id])
  if (!linha) throw naoAchei()
  if (nome === 'alunos') {
    linha.niveis = (await banco.q<{ nivel_id: number }>(
      'select nivel_id from usuario_nivel where usuario_id = $1 order by nivel_id', [id])).map((n) => n.nivel_id)
  }
  const ids = r.campos.filter((c) => c.tipo === 'pdf' || c.tipo === 'imagem').map((c) => linha[c.nome]).filter(Boolean)
  const arquivos = ids.length
    ? await banco.q<ArquivoEnviado>('select id, nome from arquivo where id = any($1::uuid[])', [ids]) : []
  return { registro: linha, arquivos }
}

type Limpo = Record<string, Valor>

async function limpar(banco: Banco, r: Recurso, dados: Record<string, unknown>) {
  const limpo: Limpo = {}
  const erros: Record<string, string> = {}
  for (const c of r.campos) {
    const bruto = dados[c.nome]
    const v = typeof bruto === 'string' ? bruto.trim() : bruto
    const vazio = v === undefined || v === null || v === ''
    if (vazio && c.obrigatorio) {
      erros[c.nome] = 'Preencha este campo.'
      continue
    }
    const erro = (m: string) => { erros[c.nome] = m }
    const existe = async (sql: string) => {
      if ((await banco.q(sql, [v])).length) limpo[c.nome] = v as Valor
      else erro('Escolha uma opção da lista.')
    }
    switch (c.tipo) {
      case 'texto': case 'longo': case 'email': case 'link': {
        const t = vazio ? '' : String(v)
        if (t.length > (c.max ?? 20_000)) erro(`Use no máximo ${c.max ?? 20_000} caracteres.`)
        else if (c.tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) erro('Confira o email.')
        else if (c.tipo === 'link' && t && !(URL.canParse(t) && /^https?:$/.test(new URL(t).protocol))) {
          erro('Cole o link inteiro, começando com https://')
        } else limpo[c.nome] = t
        break
      }
      case 'senha': if (!vazio) limpo[c.nome] = String(bruto); break
      case 'sim': limpo[c.nome] = v === true; break
      case 'numero':
        if (Number.isInteger(v) && (v as number) > 0 && (v as number) < 100) limpo[c.nome] = v as number
        else erro('Use um número de 1 a 99.')
        break
      case 'dia':
        if (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 7) limpo[c.nome] = v as number
        else erro('Escolha uma opção da lista.')
        break
      case 'data': if (dataValida(String(v))) limpo[c.nome] = String(v); else erro('Confira a data.'); break
      case 'hora':
        if (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v))) limpo[c.nome] = String(v)
        else erro('Confira o horário.')
        break
      case 'perfil':
        if (v === 'aluno' || v === 'assinante') limpo[c.nome] = v
        else erro('Escolha uma opção da lista.')
        break
      case 'niveis':
        limpo[c.nome] = [...new Set((Array.isArray(v) ? v : []).filter(ehId))]
        break
      case 'nivel': case 'horario':
        if (vazio) limpo[c.nome] = null
        else if (!ehId(v)) erro('Escolha uma opção da lista.')
        else await existe(`select 1 from ${c.tipo} where id = $1`)
        break
      case 'pdf': case 'imagem':
        if (vazio) limpo[c.nome] = null
        else if (!/^[0-9a-f-]{36}$/.test(String(v))) erro('Envie o arquivo de novo.')
        else {
          const a = await um<{ tipo: string }>(banco, 'select tipo from arquivo where id = $1', [v])
          const certo = c.tipo === 'pdf' ? a?.tipo === 'application/pdf' : a?.tipo.startsWith('image/')
          if (certo) limpo[c.nome] = String(v)
          else erro(c.tipo === 'pdf' ? 'Envie um arquivo PDF.' : 'Envie uma imagem JPG, PNG, GIF ou WebP.')
        }
        break
    }
  }
  return { limpo, erros }
}

/** Regras que dependem de mais de um campo ou do que já está no banco. */
async function conferirRegras(
  s: Servicos, eu: Eu, nome: NomeRecurso, id: number | null, l: Limpo, erros: Record<string, string>,
) {
  const { banco } = s
  const outro = async (sql: string, ...p: unknown[]) => (await banco.q(sql, [id ?? 0, ...p])).length > 0
  if (l.hora_inicio && l.hora_fim && l.hora_fim <= l.hora_inicio) {
    erros.hora_fim = 'O horário de fim deve ser depois do horário de início.'
  }
  if (nome === 'recessos' && l.inicio && l.fim && l.fim < l.inicio) {
    erros.fim = 'O fim do recesso deve ser depois do início.'
  }
  if (nome === 'cancelamentos' && l.horario_id && l.data) {
    const h = await um<{ dia_semana: number }>(banco, 'select dia_semana from horario where id = $1', [l.horario_id])
    if (h && h.dia_semana !== diaDaSemana(String(l.data))) {
      erros.data = `Essa aula acontece em outro dia da semana (${DIAS[h.dia_semana]}).`
    } else if (await outro('select 1 from cancelamento where id <> $1 and horario_id = $2 and data = $3', l.horario_id, l.data)) {
      erros.data = 'Essa aula já está cancelada nessa data.'
    }
  }
  if (nome === 'niveis' && l.numero && await outro('select 1 from nivel where id <> $1 and numero = $2', l.numero)) {
    erros.numero = 'Já existe um nível com esse número.'
  }
  if (l.email && await outro('select 1 from usuario where id <> $1 and lower(email) = lower($2)', l.email)) {
    erros.email = 'Já existe uma conta com esse email.'
  }
  if (l.senha) {
    const fraca = senhaFraca(String(l.senha), [String(l.nome ?? ''), String(l.email ?? '').split('@')[0]])
    if (fraca) erros.senha = fraca
  }
  if (nome === 'professores' && id === eu.id && !(l.ativo && l.admin)) {
    erros[l.ativo ? 'admin' : 'ativo'] = 'Você não pode tirar o próprio acesso.'
  }
}

export interface Salvo { id: number; link?: string; enviado?: boolean }

export async function salvar(
  s: Servicos, eu: Eu, nome: NomeRecurso, id: number | null, dados: Record<string, unknown>,
  fixos: Limpo = {},
): Promise<Salvo> {
  const { banco } = s
  const r = recurso(nome)
  const antes = id === null ? null : (await abrir(banco, eu, nome, id)).registro
  const { limpo, erros } = await limpar(banco, r, dados)
  await conferirRegras(s, eu, nome, id, limpo, erros)
  if (Object.keys(erros).length) throw new Falha(400, 'Confira os campos destacados.', erros)

  if (nome === 'extras' && id === null && !limpo.link_meet) {
    const h = await um<{ link_meet: string }>(banco,
      `select link_meet from horario where nivel_id = $1 and link_meet <> '' order by dia_semana, hora_inicio limit 1`,
      [limpo.nivel_id])
    limpo.link_meet = h?.link_meet ?? ''
  }

  const { senha, niveis, ...linha } = { ...limpo, ...fixos }
  if (nome === 'professores') linha.professor = true
  const nomes = Object.keys(linha)
  const valores = Object.values(linha)
  let novo = id
  if (id === null) {
    const [criado] = await banco.q<{ id: number }>(
      `insert into ${r.tabela} (${nomes.join(', ')}) values (${nomes.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
      valores)
    novo = criado.id
  } else {
    await banco.q(
      `update ${r.tabela} set ${nomes.map((n, i) => `${n} = $${i + 2}`).join(', ')} where id = $1`, [id, ...valores])
  }
  const salvo: Salvo = { id: novo! }

  if (nome === 'alunos') {
    await banco.lote([
      ['delete from usuario_nivel where usuario_id = $1', [novo]],
      [`insert into usuario_nivel (usuario_id, nivel_id)
        select $1, id from nivel where id = any($2::int[])`, [novo, niveis ?? []]],
    ])
  }
  if (senha) await gravarSenha(banco, novo!, String(senha))
  if (id === null && nome === 'alunos' && limpo.perfil === 'aluno') {
    Object.assign(salvo, await darBoasVindas(s, novo!, String(limpo.nome), String(limpo.email)))
  } else if (id === null && nome === 'professores' && !senha) {
    salvo.link = await criarLink(s, novo!)
  }
  if (antes) await limparArquivos(s, r, antes, linha)
  return salvo
}

export async function apagar(s: Servicos, eu: Eu, nome: NomeRecurso, id: number) {
  const r = recurso(nome)
  const { registro } = await abrir(s.banco, eu, nome, id)
  if (nome === 'professores' && id === eu.id) throw new Falha(409, 'Você não pode apagar a própria conta.')
  // Apagar um professor leva os posts dele, e os arquivos dos posts vão junto.
  const dosPosts = r.tabela === 'usuario'
    ? await s.banco.q<Registro>('select imagem_id, arquivo_id from post where autor_id = $1', [id]) : []
  try {
    await s.banco.q(`delete from ${r.tabela} where id = $1`, [id])
  } catch (erro) {
    // 23503 e 23001: ainda há aulas, materiais ou posts apontando para o nível.
    if (['23503', '23001'].includes((erro as { code?: string }).code ?? '')) {
      throw new Falha(409, 'Há aulas, materiais ou posts neste nível. Mude ou apague esses itens primeiro.')
    }
    throw erro
  }
  await limparArquivos(s, r, registro, {})
  for (const p of dosPosts) await limparArquivos(s, recurso('posts'), p, {})
}

/** Apaga do armazenamento o que foi trocado ou ficou sem dono. */
async function limparArquivos({ banco, arquivos }: Servicos, r: Recurso, antes: Registro, depois: Limpo) {
  for (const c of r.campos) {
    const velho = antes[c.nome]
    if ((c.tipo !== 'pdf' && c.tipo !== 'imagem') || !velho || velho === depois[c.nome]) continue
    const solto = await um<{ caminho: string }>(banco,
      `delete from arquivo f where f.id = $1
         and not exists (select 1 from aula where material_id = f.id)
         and not exists (select 1 from material where arquivo_id = f.id)
         and not exists (select 1 from post where f.id in (imagem_id, arquivo_id))
       returning caminho`, [velho])
    if (solto) await arquivos.apagar(solto.caminho).catch((e) => console.error('Arquivo não apagado:', e))
  }
}
