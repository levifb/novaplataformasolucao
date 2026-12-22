export interface Nivel { id: number; numero: number; nome: string }

export interface Eu {
  id: number
  email: string
  nome: string
  professor: boolean
  admin: boolean
  /** Assinantes ainda não têm conteúdo. */
  acesso: boolean
  niveis: Nivel[]
  /** 'blob' manda o arquivo direto para o armazenamento da Vercel. */
  envio: 'blob' | 'direto'
}

export interface Pagina<T> { itens: T[]; pagina: number; paginas: number }

export interface AulaResumo {
  id: number; titulo: string; data: string; nivel: string; gravacao: boolean; material: boolean
}
export interface Comentario {
  id: number; texto: string; criado_em: string; autor: string; professor: boolean
  editavel: boolean; excluivel: boolean
}
export interface AulaDetalhe {
  id: number; titulo: string; data: string; nivel: string
  link_gravacao: string; drive_id: string | null; material: boolean; comentarios: Comentario[]
}
export interface Material {
  id: number; titulo: string; descricao: string; nivel: string; criado_em: string
}
export interface PostResumo {
  id: number; titulo: string; resumo: string; criado_em: string; nivel: string | null
  autor: string; professor: boolean; comentarios: number; aberto: boolean
}
export interface PostDetalhe {
  id: number; titulo: string; texto: string; criado_em: string; nivel: string | null
  autor: string; professor: boolean; aberto: boolean; imagem: boolean; anexo: boolean
  comentarios: Comentario[]
}

export interface Ocorrencia {
  data: string; inicio: string; fim: string; nivel: number; nome: string; link: string
  /** Só nas aulas da grade semanal. */
  horario_id: number | null
  cancelamento: { id: number; motivo: string } | null
}
export interface Dia { data: string; aulas: Ocorrencia[] }
export interface Inicio {
  hoje: string; proxima: Ocorrencia | null; ao_vivo: boolean; proximos_dias: Dia[]
}
export interface Recesso { id: number; descricao: string; inicio: string; fim: string }
export interface Horario {
  id: number; nivel_id: number; nivel: string; dia_semana: number
  hora_inicio: string; hora_fim: string; rotulo: string; link_meet: string
}
export interface Mes { id: string; nome: string; ano: number; semanas: string[][]; recessos: Recesso[] }
export interface Calendario {
  hoje: string; meses: Mes[]; dias: Dia[]; horarios: Horario[]
  cancelamentos: { id: number; data: string; motivo: string; nome: string; hora_inicio: string }[]
}

export interface ItemAdmin { id: number; titulo: string; detalhe: string }
export type Valor = string | number | boolean | number[] | null
export type Registro = Record<string, Valor>
export interface ArquivoEnviado { id: string; nome: string }
