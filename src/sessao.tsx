import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Eu } from '../comum/tipos.ts'
import { api, ErroApi, esquecerTudo, quandoPerderSessao } from './api.ts'

interface Sessao {
  /** `undefined` enquanto não se sabe; `null` para quem não entrou. */
  eu: Eu | null | undefined
  erro?: string
  atualizar: () => Promise<void>
  sair: () => Promise<void>
}
const Contexto = createContext<Sessao | null>(null)

export function ProvedorDeSessao({ children }: { children: ReactNode }) {
  const [eu, setEu] = useState<Eu | null>()
  const [erro, setErro] = useState<string>()

  const atualizar = useCallback(async () => {
    try {
      setEu(await api<Eu>('GET', '/eu'))
      setErro(undefined)
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) setEu(null)
      else setErro((e as Error).message)
    }
  }, [])
  const sair = useCallback(async () => {
    await api('POST', '/sair', {})
    esquecerTudo()
    setEu(null)
  }, [])
  useEffect(() => {
    quandoPerderSessao(() => { esquecerTudo(); setEu(null) })
    void atualizar()
  }, [atualizar])

  const valor = useMemo(() => ({ eu, erro, atualizar, sair }), [eu, erro, atualizar, sair])
  return <Contexto value={valor}>{children}</Contexto>
}

export const useSessao = () => use(Contexto)!
/** Para páginas que só existem depois do login. */
export const useEu = () => useSessao().eu!
