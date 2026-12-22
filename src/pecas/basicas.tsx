import { useEffect, type ReactNode } from 'react'
import { Link, useViewTransitionState } from 'react-router'
import type { ErroApi } from '../api.ts'
import { CURVA } from './curva.ts'

export const plural = (n: number, palavra: string) => `${n} ${palavra}${n === 1 ? '' : 's'}`

export function useTitulo(titulo?: string) {
  useEffect(() => { document.title = titulo ? `${titulo} | Curso Solução` : 'Curso Solução' }, [titulo])
}

/** Só aparece se a resposta demorar (atraso no CSS). */
export const Carregando = () => (
  <div className="carregando-curva" role="status">
    <svg viewBox="0 0 640 300" aria-hidden="true">
      <path d={CURVA} />
      <path className="corre" pathLength="100" d={CURVA} />
    </svg>
    <span className="so-leitor">Carregando</span>
  </div>
)

export function Falhou({ erro, tentar }: { erro: ErroApi; tentar: () => void }) {
  return (
    <div className="vazio" role="alert">
      <p>{erro.message}</p>
      <button type="button" className="botao botao-leve" onClick={tentar}>Tentar de novo</button>
    </div>
  )
}

/** Link de lista cujo título vira o título da página aberta. */
export function LinkDeTitulo({ para, titulo, classe, antes, children }: {
  para: string; titulo: string; classe?: string; antes?: ReactNode; children?: ReactNode
}) {
  return (
    <Link to={para} className={classe} state={{ titulo }} viewTransition>
      {antes}
      <Corpo dentro={!!antes}>
        <Titulo para={para}>{titulo}</Titulo>
        {children}
      </Corpo>
    </Link>
  )
}
const Corpo = ({ dentro, children }: { dentro: boolean; children: ReactNode }) =>
  dentro ? <span className="linha-texto">{children}</span> : <>{children}</>
function Titulo({ para, children }: { para: string; children: string }) {
  const viajando = useViewTransitionState(para)
  return <span className="linha-titulo" style={viajando ? { viewTransitionName: 'titulo' } : undefined}>{children}</span>
}

export const Meta = ({ itens }: { itens: (string | false | null)[] }) => (
  <span className="linha-meta">{itens.filter(Boolean).map((t) => <span key={String(t)}>{t}</span>)}</span>
)
