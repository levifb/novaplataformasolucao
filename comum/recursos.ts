// O que a administração edita. O servidor valida e grava a partir desta lista,
// e as telas montam os formulários com ela: campo novo entra só aqui e no banco.

export type TipoCampo =
  | 'texto' | 'longo' | 'email' | 'senha' | 'link' | 'numero' | 'data' | 'hora' | 'sim'
  | 'nivel' | 'niveis' | 'horario' | 'dia' | 'pdf' | 'imagem' | 'perfil'

export interface Campo {
  nome: string
  rotulo: string
  tipo: TipoCampo
  obrigatorio?: boolean
  max?: number
  ajuda?: string
  /** Texto da opção vazia, em campos de nível. */
  vazio?: string
  padrao?: string | boolean
}

export interface Recurso {
  tabela: string
  plural: string
  novo: string
  salvar: string
  ajuda?: string
  /** Só superusuário. */
  restrito?: boolean
  semCriar?: boolean
  campos: Campo[]
}

const titulo: Campo = { nome: 'titulo', rotulo: 'Título', tipo: 'texto', obrigatorio: true, max: 200 }
const nivel: Campo = { nome: 'nivel_id', rotulo: 'Nível', tipo: 'nivel', obrigatorio: true }
const horas: Campo[] = [
  { nome: 'hora_inicio', rotulo: 'Início', tipo: 'hora', obrigatorio: true },
  { nome: 'hora_fim', rotulo: 'Fim', tipo: 'hora', obrigatorio: true },
]
const rotulo: Campo = {
  nome: 'rotulo', rotulo: 'Rótulo', tipo: 'texto', max: 100,
  ajuda: 'Opcional. Ex.: Nível 1 avançado. Aparece no lugar do nome do nível.',
}
const conta: Campo[] = [
  { nome: 'nome', rotulo: 'Nome', tipo: 'texto', obrigatorio: true, max: 150 },
  { nome: 'sobrenome', rotulo: 'Sobrenome', tipo: 'texto', max: 150 },
  { nome: 'email', rotulo: 'Email', tipo: 'email', obrigatorio: true, max: 254 },
]
const senha: Campo = {
  nome: 'senha', rotulo: 'Senha', tipo: 'senha',
  ajuda: 'Opcional. Em branco, a pessoa cria a própria senha pelo link.',
}
const ativo: Campo = { nome: 'ativo', rotulo: 'Conta ativa', tipo: 'sim', padrao: true }

export const RECURSOS = {
  aulas: {
    tabela: 'aula', plural: 'Aulas', novo: 'Nova aula', salvar: 'Salvar aula',
    ajuda: 'Gravações e materiais resolvidos das aulas que já aconteceram.',
    campos: [
      titulo,
      { nome: 'data', rotulo: 'Data da aula', tipo: 'data', obrigatorio: true },
      nivel,
      {
        nome: 'link_gravacao', rotulo: 'Link da gravação (Google Drive)', tipo: 'link',
        ajuda: 'Ex.: https://drive.google.com/file/d/ID/view',
      },
      {
        nome: 'material_id', rotulo: 'Material resolvido (PDF)', tipo: 'pdf',
        ajuda: 'O material sem resolução vai em Materiais.',
      },
    ],
  },
  materiais: {
    tabela: 'material', plural: 'Materiais', novo: 'Novo material', salvar: 'Salvar material',
    campos: [
      titulo, nivel,
      { nome: 'descricao', rotulo: 'Descrição', tipo: 'longo' },
      { nome: 'arquivo_id', rotulo: 'Arquivo (PDF)', tipo: 'pdf', obrigatorio: true },
    ],
  },
  horarios: {
    tabela: 'horario', plural: 'Grade semanal', novo: 'Novo horário', salvar: 'Salvar horário',
    ajuda: 'Aulas que se repetem toda semana.',
    campos: [
      nivel,
      { nome: 'dia_semana', rotulo: 'Dia da semana', tipo: 'dia', obrigatorio: true },
      ...horas, rotulo,
      { nome: 'link_meet', rotulo: 'Link do Meet', tipo: 'link' },
    ],
  },
  extras: {
    tabela: 'aula_extra', plural: 'Aulas avulsas', novo: 'Nova aula avulsa', salvar: 'Cadastrar aula',
    ajuda: 'Aulas em uma data só. Acontecem mesmo durante um recesso.',
    campos: [
      nivel,
      { nome: 'data', rotulo: 'Data', tipo: 'data', obrigatorio: true },
      ...horas, rotulo,
      {
        nome: 'link_meet', rotulo: 'Link do Meet', tipo: 'link',
        ajuda: 'Opcional. Em branco, a aula nova usa o link do Meet do nível.',
      },
    ],
  },
  cancelamentos: {
    tabela: 'cancelamento', plural: 'Aulas canceladas', novo: 'Cancelar aula', salvar: 'Cancelar esta aula',
    ajuda: 'Cada item cancela uma data da grade semanal. Apagar o item traz a aula de volta.',
    campos: [
      { nome: 'horario_id', rotulo: 'Aula da grade', tipo: 'horario', obrigatorio: true },
      { nome: 'data', rotulo: 'Data', tipo: 'data', obrigatorio: true },
      {
        nome: 'motivo', rotulo: 'Motivo', tipo: 'texto', max: 200,
        ajuda: 'Opcional. Os alunos veem este texto.',
      },
    ],
  },
  recessos: {
    tabela: 'recesso', plural: 'Recessos', novo: 'Novo recesso', salvar: 'Salvar recesso',
    ajuda: 'Períodos em que a grade semanal não acontece.',
    campos: [
      { nome: 'descricao', rotulo: 'Descrição', tipo: 'texto', obrigatorio: true, max: 100 },
      { nome: 'inicio', rotulo: 'Primeiro dia', tipo: 'data', obrigatorio: true },
      { nome: 'fim', rotulo: 'Último dia', tipo: 'data', obrigatorio: true },
    ],
  },
  comentarios: {
    tabela: 'comentario', plural: 'Comentários', novo: '', salvar: 'Salvar comentário', semCriar: true,
    campos: [{ nome: 'texto', rotulo: 'Texto', tipo: 'longo', obrigatorio: true, max: 5000 }],
  },
  posts: {
    tabela: 'post', plural: 'Posts', novo: 'Novo post', salvar: 'Publicar', restrito: true, semCriar: true,
    campos: [
      { nome: 'nivel_id', rotulo: 'Nível', tipo: 'nivel', vazio: 'Todos os níveis' },
      titulo,
      { nome: 'texto', rotulo: 'Texto', tipo: 'longo', obrigatorio: true },
      { nome: 'imagem_id', rotulo: 'Imagem', tipo: 'imagem', ajuda: 'Opcional. JPG, PNG, GIF ou WebP.' },
      { nome: 'arquivo_id', rotulo: 'Anexo (PDF)', tipo: 'pdf', ajuda: 'Opcional.' },
      { nome: 'comentarios_habilitados', rotulo: 'Permitir comentários', tipo: 'sim', padrao: true },
    ],
  },
  alunos: {
    tabela: 'usuario', plural: 'Alunos', novo: 'Novo aluno', salvar: 'Salvar aluno', restrito: true,
    campos: [
      ...conta,
      { nome: 'niveis', rotulo: 'Níveis', tipo: 'niveis' },
      { nome: 'perfil', rotulo: 'Perfil', tipo: 'perfil', obrigatorio: true, padrao: 'aluno' },
      senha, ativo,
    ],
  },
  professores: {
    tabela: 'usuario', plural: 'Professores', novo: 'Novo professor', salvar: 'Salvar professor',
    restrito: true,
    campos: [
      ...conta, senha, ativo,
      {
        nome: 'admin', rotulo: 'Superusuário', tipo: 'sim',
        ajuda: 'Pode tudo, inclusive cadastrar alunos e professores.',
      },
    ],
  },
  niveis: {
    tabela: 'nivel', plural: 'Níveis', novo: 'Novo nível', salvar: 'Salvar nível', restrito: true,
    campos: [
      { nome: 'numero', rotulo: 'Número', tipo: 'numero', obrigatorio: true },
      { nome: 'nome', rotulo: 'Nome', tipo: 'texto', obrigatorio: true, max: 50 },
      { nome: 'descricao', rotulo: 'Descrição', tipo: 'texto', max: 100 },
    ],
  },
} satisfies Record<string, Recurso>

export type NomeRecurso = keyof typeof RECURSOS
export const ehRecurso = (s: string): s is NomeRecurso => Object.hasOwn(RECURSOS, s)
export const recurso = (nome: NomeRecurso): Recurso => RECURSOS[nome]
