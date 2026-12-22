export type Comando = [sql: string, parametros?: unknown[]]

export interface Banco {
  q<T = Record<string, unknown>>(sql: string, parametros?: unknown[]): Promise<T[]>
  /** Vários comandos numa transação só. */
  lote(comandos: Comando[]): Promise<void>
}

export async function bancoNeon(url: string): Promise<Banco> {
  const { neon } = await import('@neondatabase/serverless')
  const sql = neon(url)
  return {
    q: async <T>(s: string, p: unknown[] = []) => (await sql.query(s, p)) as T[],
    lote: async (comandos) => {
      if (comandos.length) await sql.transaction(comandos.map(([s, p = []]) => sql.query(s, p)))
    },
  }
}

/** Postgres dentro do próprio Node, para desenvolver e testar. Sem pasta, fica na memória. */
export async function bancoLocal(pasta?: string): Promise<Banco> {
  const { PGlite } = await import('@electric-sql/pglite')
  const db = await PGlite.create(pasta)
  return {
    q: async <T>(s: string, p: unknown[] = []) => (await db.query<T>(s, p)).rows,
    lote: async (comandos) => {
      await db.transaction(async (t) => {
        for (const [s, p = []] of comandos) await t.query(s, p)
      })
    },
  }
}

export async function um<T>(banco: Banco, sql: string, parametros?: unknown[]) {
  return (await banco.q<T>(sql, parametros))[0] as T | undefined
}

/** Instante em ISO, igual nos dois bancos. */
export const iso = (coluna: string) =>
  `to_char(${coluna} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`
export const hm = (coluna: string) => `to_char(${coluna}, 'HH24:MI')`
