import { diaDaSemana, emBrasilia, somarDias } from '../comum/datas.ts'
import { novoCaminho } from './arquivos.ts'
import type { Servicos } from './contas.ts'
import { cifrar } from './senha.ts'

export const SENHA_DEMO = 'solucao-demo'

const AULAS: Record<number, string[]> = {
  1: ['Princípio da casa dos pombos', 'Paridade em tabuleiros', 'Critérios de divisibilidade', 'Áreas por decomposição'],
  2: ['Congruências módulo n', 'Desigualdade das médias', 'Quadriláteros inscritíveis', 'Contagem dupla',
    'Fatoração e equações em inteiros', 'Potência de ponto'],
  3: ['Ordem de um elemento e raízes primitivas', 'Inversão', 'Invariantes e monovariantes', 'Equações funcionais'],
}

/** PDF de uma página, com o título escrito. */
export function pdf(titulo: string) {
  const conteudo = `BT /F1 20 Tf 60 760 Td (${titulo.replace(/[()\\]/g, ' ')}) Tj ET`
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]
  let saida = '%PDF-1.4\n'
  const posicoes = objetos.map((o, i) => {
    const p = saida.length
    saida += `${i + 1} 0 obj\n${o}\nendobj\n`
    return p
  })
  const inicio = saida.length
  saida += `xref\n0 6\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`
  saida += `trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${inicio}\n%%EOF`
  return Buffer.from(saida, 'latin1')
}

/** Contas e conteúdo inventados. Só em banco vazio. */
export async function criarDemo({ banco, arquivos, agora }: Servicos) {
  if ((await banco.q('select 1 from usuario limit 1')).length) {
    throw new Error('Já existem contas neste banco. A demonstração precisa de um banco vazio.')
  }
  const { hoje } = emBrasilia(agora())
  const senha = await cifrar(SENHA_DEMO)
  const inserir = async (tabela: string, d: Record<string, unknown>) => {
    const k = Object.keys(d)
    const [l] = await banco.q<{ id: number }>(
      `insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
      Object.values(d))
    return l.id
  }
  const arquivo = async (titulo: string) => {
    const caminho = novoCaminho(`${titulo}.pdf`)
    const dados = pdf(titulo)
    await arquivos.gravar(caminho, dados, 'application/pdf')
    return inserir('arquivo', { caminho, nome: 'demo.pdf', tipo: 'application/pdf', tamanho: dados.length })
  }
  const conta = async (email: string, nome: string, mais: object = {}, ...niveis: number[]) => {
    const id = await inserir('usuario', { email: `${email}@demo.test`, nome, senha, ...mais })
    for (const n of niveis) await banco.q('insert into usuario_nivel values ($1, $2)', [id, n])
    return id
  }
  const ana = await conta('aluno', 'Ana', {}, 2)
  const bruno = await conta('dois-niveis', 'Bruno', {}, 1, 2)
  await conta('assinante', 'Davi', { perfil: 'assinante' })
  const carla = await conta('professor', 'Carla', { professor: true })
  await conta('admin', 'Teresa', { professor: true, admin: true })

  for (const [n, titulos] of Object.entries(AULAS)) {
    const nivel = Number(n)
    for (const [i, titulo] of titulos.entries()) {
      const aula = await inserir('aula', {
        titulo, nivel_id: nivel, data: somarDias(hoje, -7 * (i + 1) - nivel),
        material_id: i % 3 ? await arquivo(titulo) : null,
      })
      if (titulo === 'Desigualdade das médias') {
        await inserir('comentario', {
          aula_id: aula, autor_id: ana, texto: 'No problema 3, por que a igualdade só vale com a = b = c?' })
        await inserir('comentario', {
          aula_id: aula, autor_id: carla,
          texto: 'Porque usamos MA ≥ MG nos três pares ao mesmo tempo. A igualdade em cada par força os três valores a serem iguais.' })
      }
    }
    const lista = `Lista ${n}: ${titulos[0].toLowerCase()}`
    await inserir('material', {
      titulo: lista, nivel_id: nivel, arquivo_id: await arquivo(lista),
      descricao: 'Tente os problemas 1 a 6 antes da aula. Os dois últimos são difíceis.' })
  }

  const meet = (n: number) => `https://meet.google.com/demo-n${n}`
  const horario = (nivel: number, dia_semana: number, hora_inicio: string, hora_fim: string, rotulo = '') =>
    inserir('horario', { nivel_id: nivel, dia_semana, hora_inicio, hora_fim, rotulo, link_meet: meet(nivel) })
  await horario(1, 5, '08:00', '09:40')
  await horario(1, 0, '19:20', '21:00', 'Nível 1 avançado')
  const quarta = await horario(2, 2, '19:20', '21:00')
  await horario(2, 0, '19:20', '21:00', 'Nível 2 avançado')
  await horario(3, 2, '19:20', '21:00')
  await inserir('cancelamento', {
    horario_id: quarta, motivo: 'viagem do professor', data: somarDias(hoje, ((2 - diaDaSemana(hoje) + 7) % 7) + 7) })
  await inserir('aula_extra', {
    nivel_id: 2, data: somarDias(hoje, 4), hora_inicio: '15:00', hora_fim: '17:00',
    rotulo: 'Simulado comentado', link_meet: meet(2) })
  const ano = hoje.slice(0, 4)
  await inserir('recesso', { descricao: 'Férias de julho', inicio: `${ano}-07-01`, fim: `${ano}-07-31` })

  const aviso = await inserir('post', {
    autor_id: carla, titulo: 'Simulado no estilo da OBM',
    texto: 'O simulado tem cinco problemas e quatro horas e meia.\n\nEscrevam as soluções à mão, como na prova, e tragam para a aula de correção.' })
  await inserir('comentario', { post_id: aviso, autor_id: bruno, texto: 'Pode usar compasso?' })
  await inserir('post', {
    autor_id: carla, nivel_id: 2, titulo: 'Leitura para quem gostou de congruências',
    texto: 'Tentem provar o pequeno teorema de Fermat contando colares coloridos. Na próxima aula comparamos com a prova por indução.' })
  await inserir('post', {
    autor_id: carla, nivel_id: 1, titulo: 'Mudança de horário no sábado',
    texto: 'A aula de sábado começa às 8h em ponto.', comentarios_habilitados: false })
}
