// Datas de calendário circulam como 'AAAA-MM-DD' e horas como 'HH:MM'.
// Texto nesse formato compara e ordena certo, sem fuso no meio.

export const FUSO = 'America/Sao_Paulo'
export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
/** Começa na segunda, como `dia_semana` no banco. */
export const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']

const utc = (dia: string) => new Date(`${dia}T00:00:00Z`)
const texto = (d: Date) => d.toISOString().slice(0, 10)

export function somarDias(dia: string, n: number) {
  const d = utc(dia)
  d.setUTCDate(d.getUTCDate() + n)
  return texto(d)
}

/** 0 é segunda. */
export const diaDaSemana = (dia: string) => (utc(dia).getUTCDay() + 6) % 7
export const numeroDoDia = (dia: string) => Number(dia.slice(8))
export const nomeDoMes = (dia: string) => MESES[Number(dia.slice(5, 7)) - 1]
export const ultimoDoMes = (dia: string) =>
  texto(new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)), 0)))

export function dataValida(dia: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false
  const d = utc(dia)
  return !Number.isNaN(d.getTime()) && texto(d) === dia
}

/** Dia e hora de Brasília. */
export function emBrasilia(instante: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(instante).map((x) => [x.type, x.value]),
  )
  return { hoje: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

/** segunda, 28 de dezembro */
export const porExtenso = (dia: string) =>
  `${DIAS[diaDaSemana(dia)]}, ${numeroDoDia(dia)} de ${nomeDoMes(dia).toLowerCase()}`

export function relativo(dia: string, hoje: string) {
  if (dia === hoje) return 'hoje'
  if (dia === somarDias(hoje, 1)) return 'amanhã'
  return porExtenso(dia)
}

/** 9/12/2026 */
export const curta = (dia: string) =>
  `${numeroDoDia(dia)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`

export function momento(iso: string) {
  const { hoje, hora } = emBrasilia(new Date(iso))
  return { dia: curta(hoje), hora }
}

export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
