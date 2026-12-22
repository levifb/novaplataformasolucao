// Traz contas, aulas, calendário, posts e arquivos de uma pasta com db.sqlite3 e
// media/, tanto da plataforma original quanto da versão em Django que veio depois.
//
//   npm run importar -- "C:/caminho/da/pasta"                (só em banco vazio)
//   npm run importar -- "C:/caminho/da/pasta" --substituir   (apaga tudo antes)
//
// O banco antigo é aberto só para leitura, os ids e as senhas continuam os mesmos
// e ninguém recebe email.
import { existsSync, realpathSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { basename, join, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { arquivosBlob, conferirConteudo, novoCaminho, type Arquivos } from '../servidor/arquivos.ts'
import { bancoNeon, type Banco, type Comando } from '../servidor/banco.ts'
import { migrar } from '../servidor/migracoes.ts'

type Linha = Record<string, string | number | null>

const TABELAS = `usuario, usuario_nivel, nivel, sessao, chave_senha, tentativa, arquivo, aula, material,
  horario, aula_extra, cancelamento, recesso, post, comentario`

export async function importar(banco: Banco, arquivos: Arquivos, pasta: string, substituir = false) {
  const origem = join(pasta, 'db.sqlite3')
  if (!existsSync(origem)) throw new Error(`Não achei ${origem}.`)
  const jaTem = (await banco.q('select 1 from usuario limit 1')).length > 0
  if (jaTem && !substituir) throw new Error('O banco de destino já tem contas. Use --substituir para apagar tudo antes.')

  const antigo = new DatabaseSync(origem, { readOnly: true })
  const nomes = new Set(antigo.prepare("select name from sqlite_master where type = 'table'").all().map((t) => t.name))
  const ler = (...opcoes: string[]) => {
    const tabela = opcoes.find((o) => nomes.has(o))
    if (!tabela) throw new Error(`Falta a tabela ${opcoes.join(' ou ')}.`)
    return antigo.prepare(`select * from ${tabela} order by id`).all() as Linha[]
  }
  const instante = (v: Linha[string]) => (v ? `${v}+00` : null)

  const comandos: Comando[] = [[`truncate ${TABELAS} restart identity cascade`]]
  const contagem: Record<string, number> = {}
  const faltando: string[] = []
  const enviados: string[] = []
  const por = (tabela: string, linhas: Record<string, unknown>[]) => {
    contagem[tabela] = (contagem[tabela] ?? 0) + linhas.length
    for (const l of linhas) {
      const k = Object.keys(l)
      comandos.push([
        `insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(l)])
    }
  }

  const media = join(pasta, 'media')
  async function arquivo(nome: Linha[string]) {
    if (!nome) return null
    const local = join(media, String(nome))
    if (!existsSync(local) || !realpathSync(local).startsWith(realpathSync(media) + sep)) {
      faltando.push(String(nome))
      return null
    }
    const dados = await readFile(local)
    const tipo = conferirConteudo(basename(local), dados.length, dados.subarray(0, 8))
    const caminho = novoCaminho(basename(local))
    await arquivos.gravar(caminho, dados, tipo)
    enviados.push(caminho)
    const id = randomUUID()
    por('arquivo', [{ id, caminho, nome: basename(local), tipo, tamanho: dados.length }])
    return id
  }

  const velhos = substituir ? await banco.q<{ caminho: string }>('select caminho from arquivo') : []
  try {
    por('nivel', ler('nucleo_nivel', 'core_nivel').map((x) => ({
      id: x.id, numero: x.numero, nome: x.nome, descricao: x.descricao })))
    por('usuario', ler('contas_usuario', 'core_aluno').map((x) => ({
      id: x.id, email: x.email, senha: x.password, nome: x.first_name, sobrenome: x.last_name,
      perfil: x.perfil ?? 'aluno', professor: !!(x.is_staff || x.is_superuser), admin: !!x.is_superuser,
      ativo: !!x.is_active, criado_em: instante(x.date_joined), ultimo_login: instante(x.last_login) })))
    por('usuario_nivel', ler('contas_usuario_niveis', 'core_aluno_niveis').map((x) => ({
      usuario_id: x.usuario_id ?? x.aluno_id, nivel_id: x.nivel_id })))

    for (const x of ler('aulas_aula', 'core_aula')) {
      por('aula', [{ id: x.id, titulo: x.titulo, data: x.data, nivel_id: x.nivel_id,
        link_gravacao: x.link_gravacao, material_id: await arquivo(x.material) }])
    }
    for (const x of ler('aulas_material', 'core_material')) {
      const arquivo_id = await arquivo(x.arquivo)
      if (arquivo_id) {
        por('material', [{ id: x.id, titulo: x.titulo, nivel_id: x.nivel_id, descricao: x.descricao,
          arquivo_id, criado_em: instante(x.criado_em) }])
      }
    }
    const horas = (x: Linha) => ({
      id: x.id, nivel_id: x.nivel_id, hora_inicio: x.hora_inicio, hora_fim: x.hora_fim, rotulo: x.rotulo, link_meet: x.link_meet })
    por('horario', ler('agenda_horarioaula', 'core_horarioaula').map((x) => ({ ...horas(x), dia_semana: x.dia_semana })))
    por('aula_extra', ler('agenda_aulaextra', 'core_aulaextra').map((x) => ({ ...horas(x), data: x.data })))
    por('cancelamento', ler('agenda_aulacancelada', 'core_aulacancelada').map((x) => ({
      id: x.id, horario_id: x.horario_id, data: x.data, motivo: x.motivo })))
    por('recesso', ler('agenda_recesso', 'core_recesso').map((x) => ({
      id: x.id, descricao: x.descricao, inicio: x.inicio, fim: x.fim })))

    for (const x of ler('comunidade_post')) {
      por('post', [{ id: x.id, titulo: x.titulo, texto: x.texto, autor_id: x.autor_id, nivel_id: x.nivel_id,
        imagem_id: await arquivo(x.imagem), arquivo_id: await arquivo(x.arquivo),
        comentarios_habilitados: !!x.comentarios_habilitados, criado_em: instante(x.criado_em) }])
    }
    // Eram duas tabelas; agora é uma só, então estes ganham id novo, na ordem em que foram escritos.
    const comentarios = [
      ...ler('aulas_comentarioaula', 'core_comentarioaula').map((x) => ({ aula_id: x.aula_id, x })),
      ...ler('comunidade_comentario').map((x) => ({ post_id: x.post_id, x })),
    ].sort((a, b) => String(a.x.criado_em).localeCompare(String(b.x.criado_em)))
    por('comentario', comentarios.map(({ x, ...pai }) => ({
      ...pai, autor_id: x.autor_id, texto: x.texto, criado_em: instante(x.criado_em) })))

    for (const t of ['nivel', 'usuario', 'aula', 'material', 'horario', 'aula_extra', 'cancelamento', 'recesso', 'post']) {
      comandos.push([`select setval(pg_get_serial_sequence('${t}', 'id'), (select coalesce(max(id), 0) + 1 from ${t}), false)`])
    }
    await banco.lote(comandos)
  } catch (erro) {
    for (const c of enviados) await arquivos.apagar(c)
    throw erro
  } finally {
    antigo.close()
  }
  for (const { caminho } of velhos) await arquivos.apagar(caminho)
  return { contagem, faltando }
}

if (import.meta.main) {
  const [pasta, ...opcoes] = process.argv.slice(2)
  if (!pasta || !process.env.DATABASE_URL) {
    console.error('Uso: npm run importar -- <pasta com db.sqlite3 e media/> [--substituir]')
    process.exit(1)
  }
  const banco = await bancoNeon(process.env.DATABASE_URL)
  await migrar(banco)
  const { contagem, faltando } = await importar(banco, await arquivosBlob(), pasta, opcoes.includes('--substituir'))
  console.table(contagem)
  for (const nome of faltando) console.error(`Arquivo ausente: ${nome}`)
}
