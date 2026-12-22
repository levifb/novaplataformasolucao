import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/**
 * Marca que desliza até o item ativo de um grupo. Aponta para o elemento com
 * [data-ativo]; `chave` muda quando a escolha muda.
 */
export function Marcador({ classe, chave }: { classe: string; chave: string }) {
  const marca = useRef<HTMLSpanElement>(null)
  const primeira = useRef(true)

  useLayoutEffect(() => {
    const m = marca.current!
    const grupo = m.parentElement!
    const por = () => {
      const ativo = grupo.querySelector<HTMLElement>('[data-ativo]')
      m.style.width = ativo ? `${larguraDe(ativo)}px` : '0px'
      if (ativo) m.style.translate = `${posicaoDe(ativo, grupo)}px`
    }
    m.classList.toggle('anima', !primeira.current)
    primeira.current = false
    por()
    // Só o tamanho mudando não pede animação.
    let inicial = true
    const olho = new ResizeObserver(() => {
      if (inicial) { inicial = false; return }
      m.classList.remove('anima')
      por()
    })
    olho.observe(grupo)
    void document.fonts?.ready.then(por)
    return () => olho.disconnect()
  }, [chave])

  return <span ref={marca} className={classe} aria-hidden="true" />
}
const larguraDe = (e: HTMLElement) => e.getBoundingClientRect().width
const posicaoDe = (e: HTMLElement, grupo: HTMLElement) =>
  e.getBoundingClientRect().left - grupo.getBoundingClientRect().left - grupo.clientLeft

const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Abas presas à rolagem lateral de um trilho: a marca acompanha o dedo. */
export function AbasDoTrilho({ trilho, nomes, rotulo }: {
  trilho: RefObject<HTMLDivElement | null>; nomes: string[]; rotulo: string
}) {
  const grupo = useRef<HTMLElement>(null)
  const marca = useRef<HTMLSpanElement>(null)
  const [visivel, setVisivel] = useState(0)

  useEffect(() => {
    const t = trilho.current!
    const itens = [...grupo.current!.querySelectorAll<HTMLElement>('a')]
    const seguir = () => {
      const posicao = t.clientWidth ? t.scrollLeft / t.clientWidth : 0
      const i = Math.min(Math.max(Math.floor(posicao), 0), itens.length - 1)
      const a = itens[i]
      const b = itens[i + 1] ?? a
      const f = Math.min(Math.max(posicao - i, 0), 1)
      marca.current!.style.translate = `${a.offsetLeft + (b.offsetLeft - a.offsetLeft) * f}px`
      marca.current!.style.width = `${a.offsetWidth + (b.offsetWidth - a.offsetWidth) * f}px`
      setVisivel(Math.round(posicao))
      // O mês fora da tela não recebe foco pelo teclado.
      ;[...t.children].forEach((m, n) => { (m as HTMLElement).inert = n !== Math.round(posicao) })
    }
    t.addEventListener('scroll', seguir, { passive: true })
    const olho = new ResizeObserver(seguir)
    olho.observe(t)
    seguir()
    return () => { t.removeEventListener('scroll', seguir); olho.disconnect() }
  }, [trilho, nomes.length])

  return (
    <nav ref={grupo} className="segmentos" aria-label={rotulo}>
      <span ref={marca} className="marcador" aria-hidden="true" />
      {nomes.map((nome, n) => (
        <a key={nome} href={`#${nome.toLowerCase()}`} aria-current={n === visivel || undefined} onClick={(e) => {
          e.preventDefault()
          const t = trilho.current!
          t.scrollTo({ left: n * t.clientWidth, behavior: calmo() ? 'auto' : 'smooth' })
        }}>{nome}</a>
      ))}
    </nav>
  )
}
