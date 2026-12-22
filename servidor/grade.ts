import type { Dia, Horario, Inicio, Mes, Ocorrencia, Recesso } from '../comum/tipos.ts'
import { diaDaSemana, nomeDoMes, somarDias, ultimoDoMes } from '../comum/datas.ts'
import { hm, type Banco } from './banco.ts'

/** Até onde a página inicial procura a próxima aula. */
const ALCANCE_DIAS = 90
const DIAS_NA_FAIXA = 8

/** Aulas dos níveis entre duas datas, inclusive, em ordem de início. `null` são todos os níveis. */
export async function ocorrencias(banco: Banco, niveis: number[] | null, de: string, ate: string) {
  const doNivel = '($1::int[] is null or n.id = any($1::int[]))'
  type Fixa = Ocorrencia & { dia_semana: number; horario_id: number }
  const [recessos, fixas, cancelamentos, extras] = await Promise.all([
    banco.q<Recesso>(
      'select id, descricao, inicio::text, fim::text from recesso where inicio <= $2 and fim >= $1', [de, ate]),
    banco.q<Fixa>(
      `select h.id as horario_id, h.dia_semana, ${hm('h.hora_inicio')} as inicio, ${hm('h.hora_fim')} as fim,
              n.numero as nivel, coalesce(nullif(h.rotulo, ''), n.nome) as nome, h.link_meet as link
       from horario h join nivel n on n.id = h.nivel_id where ${doNivel}`, [niveis]),
    banco.q<{ id: number; horario_id: number; data: string; motivo: string }>(
      'select id, horario_id, data::text, motivo from cancelamento where data between $1 and $2', [de, ate]),
    banco.q<Ocorrencia>(
      `select e.data::text, ${hm('e.hora_inicio')} as inicio, ${hm('e.hora_fim')} as fim, n.numero as nivel,
              coalesce(nullif(e.rotulo, ''), n.nome) as nome, e.link_meet as link
       from aula_extra e join nivel n on n.id = e.nivel_id
       where ${doNivel} and e.data between $2 and $3`, [niveis, de, ate]),
  ])

  const lista: Ocorrencia[] = extras.map((e) => ({ ...e, horario_id: null, cancelamento: null }))
  for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) {
    if (recessos.some((r) => r.inicio <= dia && dia <= r.fim)) continue
    for (const { dia_semana, ...h } of fixas) {
      if (dia_semana !== diaDaSemana(dia)) continue
      const c = cancelamentos.find((x) => x.horario_id === h.horario_id && x.data === dia)
      lista.push({ ...h, data: dia, cancelamento: c ? { id: c.id, motivo: c.motivo } : null })
    }
  }
  const chave = (o: Ocorrencia) => `${o.data} ${o.inicio} ${String(o.nivel).padStart(3, '0')} ${o.nome}`
  return lista.sort((a, b) => (chave(a) < chave(b) ? -1 : 1))
}

export function porDia(lista: Ocorrencia[]): Dia[] {
  const dias: Dia[] = []
  for (const o of lista) {
    if (dias.at(-1)?.data !== o.data) dias.push({ data: o.data, aulas: [] })
    dias.at(-1)!.aulas.push(o)
  }
  return dias
}

/** A próxima aula que vai acontecer (ou está acontecendo) e os dias seguintes. */
export async function proximasAulas(
  banco: Banco, niveis: number[] | null, { hoje, hora }: { hoje: string; hora: string },
): Promise<Inicio> {
  const lista = (await ocorrencias(banco, niveis, hoje, somarDias(hoje, ALCANCE_DIAS)))
    .filter((o) => o.data > hoje || o.fim > hora)
  const proxima = lista.find((o) => !o.cancelamento) ?? null
  return {
    hoje, proxima,
    ao_vivo: proxima !== null && proxima.data === hoje && proxima.inicio <= hora,
    proximos_dias: porDia(lista).slice(0, DIAS_NA_FAIXA),
  }
}

/** Semanas de domingo a sábado que cobrem o mês. */
export function semanasDoMes(primeiro: string) {
  const ultimo = ultimoDoMes(primeiro)
  const semanas: string[][] = []
  let dia = somarDias(primeiro, -((diaDaSemana(primeiro) + 1) % 7))
  while (dia <= ultimo) {
    semanas.push(Array.from({ length: 7 }, (_, i) => somarDias(dia, i)))
    dia = somarDias(dia, 7)
  }
  return semanas
}

/** Mês atual e o seguinte, mostrando só o que ainda vem. */
export async function doisMeses(banco: Banco, niveis: number[] | null, hoje: string) {
  const primeiro = `${hoje.slice(0, 8)}01`
  const seguinte = somarDias(ultimoDoMes(primeiro), 1)
  const fim = ultimoDoMes(seguinte)
  const [lista, recessos] = await Promise.all([
    ocorrencias(banco, niveis, hoje, fim),
    banco.q<Recesso>(
      `select id, descricao, inicio::text, fim::text from recesso
       where inicio <= $2 and fim >= $1 order by inicio`, [primeiro, fim]),
  ])
  const meses = [primeiro, seguinte].map((m): Mes => ({
    id: m.slice(0, 7), nome: nomeDoMes(m), ano: Number(m.slice(0, 4)), semanas: semanasDoMes(m),
    recessos: recessos.filter((r) => r.inicio <= ultimoDoMes(m) && r.fim >= m),
  }))
  return { meses, dias: porDia(lista) }
}

export const horarios = (banco: Banco) => banco.q<Horario>(
  `select h.id, h.nivel_id, n.nome as nivel, h.dia_semana, ${hm('h.hora_inicio')} as hora_inicio,
          ${hm('h.hora_fim')} as hora_fim, h.rotulo, h.link_meet
   from horario h join nivel n on n.id = h.nivel_id order by n.numero, h.dia_semana, h.hora_inicio`)
