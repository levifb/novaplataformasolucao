import { Hono } from 'hono'
import type {
  AulaDetalhe, AulaResumo, Calendario, Comentario, Eu, Material, Pagina, PostDetalhe, PostResumo,
} from '../comum/tipos.ts'
import { ehRecurso, recurso } from '../comum/recursos.ts'
import { emBrasilia } from '../comum/datas.ts'
import { abrir, apagar, conferirAcesso, ehId, listar, salvar } from './admin.ts'
import { conferirConteudo, ehCaminho, limiteDe, novoCaminho, tipoPeloNome } from './arquivos.ts'
import { hm, iso, um, type Banco } from './banco.ts'
import {
  chaveVale, criarLink, entrar, niveisDe, pedirSenha, portaria, sair, soAdmin, soProfessor, trocarSenha,
  type Ambiente, type Ctx, type Servicos,
} from './contas.ts'
import { Falha, naoAchei, proibido } from './falha.ts'
import { doisMeses, horarios, proximasAulas } from './grade.ts'

const POR_PAGINA = 10

/** Conteúdo sem nível vale para todos. `$1` é a lista de níveis da pessoa. */
const VISIVEL = '($1::int[] is null or x.nivel_id is null or x.nivel_id = any($1::int[]))'

const idDe = (c: Ctx, nome = 'id') => {
  const id = Number(c.req.param(nome))
  if (!ehId(id)) throw naoAchei()
  return id
}
const corpo = async (c: Ctx): Promise<Record<string, unknown>> => {
  const dados: unknown = await c.req.json().catch(() => null)
  if (typeof dados !== 'object' || dados === null || Array.isArray(dados)) {
    throw new Falha(400, 'Não entendemos os dados enviados.')
  }
  return dados as Record<string, unknown>
}
const texto = (v: unknown) => (typeof v === 'string' ? v : '')
const paginaDe = (c: Ctx) => {
  const n = Number(c.req.query('pagina'))
  return Number.isInteger(n) && n > 0 && n < 100_000 ? n : 1
}

/** Filtro de nível (?nivel=), busca (?q=) e paginação (?pagina=). */
async function paginar<T>(c: Ctx, colunas: string, de: string, campos: string[], ordem: string): Promise<Pagina<T>> {
  const nivel = Number(c.req.query('nivel'))
  const filtro = [
    niveisDe(c.var.eu), Number.isInteger(nivel) && nivel > 0 && nivel < 100 ? nivel : null,
    (c.req.query('q') ?? '').trim().slice(0, 200),
  ]
  const onde = `from ${de} left join nivel n on n.id = x.nivel_id where ${VISIVEL}
    and ($2::int is null or n.numero = $2::int or x.nivel_id is null)
    and ($3 = '' or ${campos.map((f) => `position(sem_acento($3) in sem_acento(x.${f})) > 0`).join(' or ')})`
  const [{ total }] = await c.var.s.banco.q<{ total: number }>(`select count(*)::int as total ${onde}`, filtro)
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))
  const pagina = Math.min(paginaDe(c), paginas)
  const itens = await c.var.s.banco.q<T>(
    `select ${colunas} ${onde} order by ${ordem} limit ${POR_PAGINA} offset ${(pagina - 1) * POR_PAGINA}`, filtro)
  return { itens, pagina, paginas }
}

const comentariosDe = (banco: Banco, eu: Eu, coluna: 'aula_id' | 'post_id', id: number) =>
  banco.q<Comentario>(
    `select c.id, c.texto, ${iso('c.criado_em')} as criado_em, coalesce(nullif(u.nome, ''), u.email) as autor,
            u.professor, c.autor_id = $2 as editavel, (c.autor_id = $2 or $3::bool) as excluivel
     from comentario c join usuario u on u.id = c.autor_id
     where c.${coluna} = $1 order by c.criado_em, c.id`, [id, eu.id, eu.professor])

const autor = "coalesce(nullif(u.nome, ''), u.email) as autor, u.professor"
const driveId = (link: string) => /^https?:\/\/drive\.google\.com\/file\/d\/([\w-]+)/.exec(link)?.[1] ?? null

/** Onde está cada arquivo que a plataforma entrega. */
const ARQUIVOS: Record<string, [tabela: string, coluna: string]> = {
  aula: ['aula', 'material_id'],
  material: ['material', 'arquivo_id'],
  imagem: ['post', 'imagem_id'],
  anexo: ['post', 'arquivo_id'],
}

export function criarApp(servicos: Servicos) {
  const app = new Hono<Ambiente>().basePath('/api')

  app.onError((erro, c) => {
    if (erro instanceof Falha) return c.json({ erro: erro.message, campos: erro.campos }, erro.status)
    console.error(erro)
    return c.json({ erro: 'A plataforma não conseguiu concluir. Tente de novo em instantes.' }, 500)
  })
  app.notFound((c) => c.json({ erro: naoAchei().message }, 404))

  app.use(async (c, next) => {
    c.set('s', servicos)
    const origem = c.req.header('origin')
    if (!['GET', 'HEAD'].includes(c.req.method) && origem) {
      const mesma = URL.canParse(origem) && new URL(origem).host === c.req.header('host')
      if (!mesma) throw proibido()
    }
    await next()
    c.header('X-Content-Type-Options', 'nosniff')
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store')
  })

  // Sem login
  app.post('/entrar', async (c) => {
    const d = await corpo(c)
    await entrar(c, texto(d.email), texto(d.senha))
    return c.json({})
  })
  app.post('/senha/pedir', async (c) => {
    await pedirSenha(c, texto((await corpo(c)).email))
    return c.json({ correio: c.var.s.correio.ligado })
  })
  app.get('/senha/:chave', async (c) => {
    await chaveVale(c, c.req.param('chave'))
    return c.json({})
  })
  app.post('/senha/:chave', async (c) => {
    await trocarSenha(c, c.req.param('chave'), texto((await corpo(c)).senha))
    return c.json({})
  })

  // Daqui para baixo, só com login: rota nova já nasce fechada.
  app.use(portaria)

  app.get('/eu', (c) => c.json(c.var.eu))
  app.post('/sair', async (c) => {
    await sair(c)
    return c.json({})
  })

  app.get('/inicio', async (c) =>
    c.json(await proximasAulas(c.var.s.banco, niveisDe(c.var.eu), emBrasilia(c.var.s.agora()))))

  app.get('/aulas', async (c) => c.json(await paginar<AulaResumo>(c,
    `x.id, x.titulo, x.data::text, n.nome as nivel, x.link_gravacao <> '' as gravacao, x.material_id is not null as material`,
    'aula x', ['titulo'], 'x.data desc, x.id desc')))

  app.get('/aulas/:id', async (c) => {
    const { s: { banco }, eu } = c.var
    const id = idDe(c)
    const aula = await um<Omit<AulaDetalhe, 'comentarios' | 'drive_id'>>(banco,
      `select x.id, x.titulo, x.data::text, n.nome as nivel, x.link_gravacao, x.material_id is not null as material
       from aula x join nivel n on n.id = x.nivel_id where ${VISIVEL} and x.id = $2`, [niveisDe(eu), id])
    if (!aula) throw naoAchei()
    return c.json({
      ...aula, drive_id: driveId(aula.link_gravacao), comentarios: await comentariosDe(banco, eu, 'aula_id', id),
    } satisfies AulaDetalhe)
  })

  app.get('/materiais', async (c) => c.json(await paginar<Material>(c,
    `x.id, x.titulo, x.descricao, n.nome as nivel, ${iso('x.criado_em')} as criado_em`,
    'material x', ['titulo', 'descricao'], 'x.criado_em desc, x.id desc')))

  app.get('/calendario', async (c) => {
    const { s: { banco, agora }, eu } = c.var
    const { hoje } = emBrasilia(agora())
    const [meses, grade, cancelamentos] = await Promise.all([
      doisMeses(banco, niveisDe(eu), hoje),
      // Os links do Meet são de todos os níveis: o aluno pode assistir a outro.
      horarios(banco),
      eu.professor
        ? banco.q<Calendario['cancelamentos'][number]>(
          `select c.id, c.data::text, c.motivo, coalesce(nullif(h.rotulo, ''), n.nome) as nome,
                  ${hm('h.hora_inicio')} as hora_inicio
           from cancelamento c join horario h on h.id = c.horario_id join nivel n on n.id = h.nivel_id
           where c.data >= $1 order by c.data, h.hora_inicio`, [hoje])
        : [],
    ])
    return c.json({ hoje, ...meses, horarios: grade, cancelamentos } satisfies Calendario)
  })

  app.get('/posts', async (c) => c.json(await paginar<PostResumo>(c,
    `x.id, x.titulo, case when length(x.texto) > 180 then left(x.texto, 179) || '…' else x.texto end as resumo,
     ${iso('x.criado_em')} as criado_em, n.nome as nivel, ${autor}, x.comentarios_habilitados as aberto,
     (select count(*)::int from comentario k where k.post_id = x.id) as comentarios`,
    'post x join usuario u on u.id = x.autor_id', ['titulo', 'texto'], 'x.criado_em desc, x.id desc')))

  app.post('/posts', soProfessor, async (c) =>
    c.json(await salvar(c.var.s, c.var.eu, 'posts', null, await corpo(c), { autor_id: c.var.eu.id }), 201))

  app.get('/posts/:id', async (c) => {
    const { s: { banco }, eu } = c.var
    const id = idDe(c)
    const post = await um<Omit<PostDetalhe, 'comentarios'>>(banco,
      `select x.id, x.titulo, x.texto, ${iso('x.criado_em')} as criado_em, n.nome as nivel, ${autor},
              x.comentarios_habilitados as aberto, x.imagem_id is not null as imagem, x.arquivo_id is not null as anexo
       from post x join usuario u on u.id = x.autor_id left join nivel n on n.id = x.nivel_id
       where ${VISIVEL} and x.id = $2`, [niveisDe(eu), id])
    if (!post) throw naoAchei()
    return c.json({ ...post, comentarios: await comentariosDe(banco, eu, 'post_id', id) } satisfies PostDetalhe)
  })

  // Comentários, iguais em aulas e posts
  const lerComentario = (dados: Record<string, unknown>) => {
    const t = texto(dados.texto).trim()
    if (!t) throw new Falha(400, 'Escreva o comentário antes de enviar.')
    if (t.length > 5000) throw new Falha(400, 'O comentário passa de 5.000 caracteres.')
    return t
  }
  app.post('/:lugar{aulas|posts}/:id/comentarios', async (c) => {
    const { s: { banco, agora }, eu } = c.var
    const [tabela, coluna] = c.req.param('lugar') === 'aulas' ? ['aula', 'aula_id'] : ['post', 'post_id']
    const alvo = await um<{ aberto: boolean }>(banco,
      `select ${tabela === 'post' ? 'x.comentarios_habilitados' : 'true'} as aberto
       from ${tabela} x where ${VISIVEL} and x.id = $2`, [niveisDe(eu), idDe(c)])
    if (!alvo) throw naoAchei()
    if (!alvo.aberto) throw new Falha(403, 'Este post não aceita comentários.')
    await banco.q(`insert into comentario (${coluna}, autor_id, texto, criado_em) values ($1, $2, $3, $4)`,
      [idDe(c), eu.id, lerComentario(await corpo(c)), agora().toISOString()])
    return c.json({}, 201)
  })
  const comentarioVisivel = async (c: Ctx) => {
    const achado = await um<{ id: number; autor_id: number }>(c.var.s.banco,
      `select k.id, k.autor_id from comentario k left join aula a on a.id = k.aula_id left join post p on p.id = k.post_id
       cross join lateral (select coalesce(a.nivel_id, p.nivel_id) as nivel_id) x where ${VISIVEL} and k.id = $2`,
      [niveisDe(c.var.eu), idDe(c)])
    if (!achado) throw naoAchei()
    return achado
  }
  app.put('/comentarios/:id', async (c) => {
    const k = await comentarioVisivel(c)
    if (k.autor_id !== c.var.eu.id) throw proibido()
    await c.var.s.banco.q('update comentario set texto = $2 where id = $1', [k.id, lerComentario(await corpo(c))])
    return c.json({})
  })
  app.delete('/comentarios/:id', async (c) => {
    const k = await comentarioVisivel(c)
    if (k.autor_id !== c.var.eu.id && !c.var.eu.professor) throw proibido()
    await c.var.s.banco.q('delete from comentario where id = $1', [k.id])
    return c.json({})
  })

  app.get('/arquivo/:tipo/:id', async (c) => {
    const { s: { banco, arquivos }, eu } = c.var
    const lugar = ARQUIVOS[c.req.param('tipo')]
    if (!lugar) throw naoAchei()
    const f = await um<{ caminho: string; nome: string; tipo: string; tamanho: number }>(banco,
      `select f.caminho, f.nome, f.tipo, f.tamanho from ${lugar[0]} x join arquivo f on f.id = x.${lugar[1]}
       where ${VISIVEL} and x.id = $2`, [niveisDe(eu), idDe(c)])
    const entrega = f && await arquivos.entregar(f.caminho)
    if (!entrega) throw naoAchei()
    if (entrega instanceof URL) return c.redirect(entrega.href)
    return c.body(entrega, 200, {
      'Content-Type': f.tipo,
      'Content-Length': String(f.tamanho),
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.nome)}`,
      'Cache-Control': 'private, max-age=3600',
    })
  })

  // Envio de arquivos: pede autorização, grava e confirma. A confirmação confere o conteúdo.
  app.post('/envios', soProfessor, async (c) => {
    const d = await corpo(c)
    const { tipo } = tipoPeloNome(texto(d.nome))
    if (Number(d.tamanho) > limiteDe(tipo)) {
      throw new Falha(400, `O arquivo passa do limite de ${limiteDe(tipo) / 2 ** 20} MB.`)
    }
    // Arquivo enviado em formulário que ninguém salvou.
    const soltos = await c.var.s.banco.q<{ caminho: string }>(
      `delete from arquivo f where f.criado_em < $1
         and not exists (select 1 from aula where material_id = f.id)
         and not exists (select 1 from material where arquivo_id = f.id)
         and not exists (select 1 from post where f.id in (imagem_id, arquivo_id))
       returning caminho`, [new Date(c.var.s.agora().getTime() - 86_400_000).toISOString()])
    await Promise.allSettled(soltos.map((f) => c.var.s.arquivos.apagar(f.caminho)))
    const caminho = novoCaminho(texto(d.nome))
    return c.json({ caminho, tipo, autorizacao: await c.var.s.arquivos.autorizar(caminho, tipo) })
  })
  const caminhoValido = (v: string) => {
    if (!ehCaminho(v)) throw new Falha(400, 'Caminho inválido.')
    return v
  }
  app.put('/envios/direto', soProfessor, async (c) => {
    if (c.var.s.arquivos.modo !== 'direto') throw naoAchei()
    const caminho = caminhoValido(c.req.query('caminho') ?? '')
    await c.var.s.arquivos.gravar(caminho, new Uint8Array(await c.req.arrayBuffer()), tipoPeloNome(caminho).tipo)
    return c.json({})
  })
  app.post('/envios/pronto', soProfessor, async (c) => {
    const { banco, arquivos } = c.var.s
    const d = await corpo(c)
    const caminho = caminhoValido(texto(d.caminho))
    const nome = texto(d.nome).slice(-200) || caminho
    if ((await banco.q('select 1 from arquivo where caminho = $1', [caminho])).length) throw proibido()
    const visto = await arquivos.espiar(caminho)
    if (!visto) throw new Falha(400, 'O arquivo não chegou. Envie de novo.')
    try {
      const tipo = conferirConteudo(caminho, visto.tamanho, visto.inicio)
      const [{ id }] = await banco.q<{ id: string }>(
        'insert into arquivo (caminho, nome, tipo, tamanho) values ($1, $2, $3, $4) returning id',
        [caminho, nome, tipo, visto.tamanho])
      return c.json({ id, nome }, 201)
    } catch (erro) {
      await arquivos.apagar(caminho)
      throw erro
    }
  })

  // Administração
  const recursoDe = (c: Ctx) => {
    const nome = c.req.param('recurso') ?? ''
    if (!ehRecurso(nome)) throw naoAchei()
    conferirAcesso(nome, c.var.eu)
    return nome
  }
  app.use('/admin/*', soProfessor)
  app.get('/admin/:recurso', async (c) =>
    c.json(await listar(c.var.s.banco, c.var.eu, recursoDe(c), (c.req.query('q') ?? '').trim(), paginaDe(c))))
  app.post('/admin/:recurso', async (c) => {
    const nome = recursoDe(c)
    if (recurso(nome).semCriar) throw proibido()
    return c.json(await salvar(c.var.s, c.var.eu, nome, null, await corpo(c)), 201)
  })
  app.get('/admin/:recurso/:id', async (c) => c.json(await abrir(c.var.s.banco, c.var.eu, recursoDe(c), idDe(c))))
  app.put('/admin/:recurso/:id', async (c) =>
    c.json(await salvar(c.var.s, c.var.eu, recursoDe(c), idDe(c), await corpo(c))))
  app.delete('/admin/:recurso/:id', async (c) => {
    await apagar(c.var.s, c.var.eu, recursoDe(c), idDe(c))
    return c.json({})
  })
  app.post('/admin/:recurso{alunos|professores}/:id/link', soAdmin, async (c) => {
    const id = idDe(c)
    await abrir(c.var.s.banco, c.var.eu, recursoDe(c), id)
    return c.json({ link: await criarLink(c.var.s, id) })
  })

  return app
}
