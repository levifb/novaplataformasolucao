import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Nivel, Pagina } from '../../comum/tipos.ts'
import { useDados } from '../api.ts'
import { useEu } from '../sessao.tsx'
import { Carregando, Falhou } from './basicas.tsx'
import { Marcador } from './Marcador.tsx'

/** Filtros, lista e paginação. O que foi escolhido fica no endereço da página. */
export function Lista<T>({ url, rotulo, niveis = true, children }: {
  url: string; rotulo: string; niveis?: boolean
  children: (itens: T[], busca: string) => ReactNode
}) {
  const [params] = useSearchParams()
  const eu = useEu()
  const consulta = params.toString()
  const { dados, erro, carregando, recarregar } = useDados<Pagina<T>>(consulta ? `${url}?${consulta}` : url)
  const ir = (n: number) => {
    const p = new URLSearchParams(params)
    if (n > 1) p.set('pagina', String(n)); else p.delete('pagina')
    return `?${p}`
  }
  return (
    <>
      <Filtros rotulo={rotulo} niveis={niveis ? eu.niveis : []} />
      <div className={carregando ? 'lista carregando' : 'lista'} aria-busy={carregando}>
        {dados ? (
          <>
            {children(dados.itens, params.get('q') ?? '')}
            {dados.paginas > 1 && (
              <nav className="paginacao" aria-label="Páginas">
                {dados.pagina > 1 && <Link className="botao botao-leve" to={ir(dados.pagina - 1)}>Anterior</Link>}
                <span>Página {dados.pagina} de {dados.paginas}</span>
                {dados.pagina < dados.paginas && <Link className="botao botao-leve" to={ir(dados.pagina + 1)}>Próxima</Link>}
              </nav>
            )}
          </>
        ) : erro ? <Falhou erro={erro} tentar={recarregar} /> : <Carregando />}
      </div>
    </>
  )
}

function Filtros({ rotulo, niveis }: { rotulo: string; niveis: Nivel[] }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const nivel = params.get('nivel') ?? ''
  const [busca, setBusca] = useState(q)
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Voltar no navegador, ou clicar no menu, muda o endereço sem passar pelo campo.
  const [visto, setVisto] = useState(q)
  if (visto !== q) {
    setVisto(q)
    if (busca.trim() !== q) setBusca(q)
  }
  useEffect(() => () => clearTimeout(espera.current), [])

  function trocar(nome: 'q' | 'nivel', valor: string) {
    setParams((p) => {
      if (valor) p.set(nome, valor); else p.delete(nome)
      p.delete('pagina')
      return p
    }, { replace: nome === 'q', preventScrollReset: true })
  }

  return (
    <search><form className="filtros" onSubmit={(e) => {
      e.preventDefault()
      clearTimeout(espera.current)
      trocar('q', busca.trim())
    }}>
      {niveis.length > 1 && (
        <fieldset className="segmentos">
          <legend className="so-leitor">Nível</legend>
          <Marcador classe="marcador" chave={nivel} />
          {[{ numero: 0, nome: 'Todos' }, ...niveis].map((n) => {
            const valor = n.numero ? String(n.numero) : ''
            return (
              <label key={n.numero} data-ativo={valor === nivel || undefined}>
                <input type="radio" name="nivel" checked={valor === nivel} onChange={() => trocar('nivel', valor)} />
                <span>{n.nome}</span>
              </label>
            )
          })}
        </fieldset>
      )}
      <div className="busca">
        <input type="search" aria-label={rotulo} placeholder={rotulo} autoComplete="off" value={busca}
          onChange={(e) => {
            const valor = e.target.value
            setBusca(valor)
            clearTimeout(espera.current)
            espera.current = setTimeout(() => trocar('q', valor.trim()), 250)
          }} />
      </div>
    </form></search>
  )
}
