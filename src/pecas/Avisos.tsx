import { useEffect, useRef, useSyncExternalStore } from 'react'

interface Aviso { id: number; texto: string; erro: boolean; saindo?: boolean }
interface Pergunta { texto: string; acao: string; responder: (sim: boolean) => void }

let avisos: Aviso[] = []
let pergunta: Pergunta | null = null
let proximo = 1
const ouvintes = new Set<() => void>()
const mudou = () => ouvintes.forEach((f) => f())
const ouvir = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }

/** Avisos somem sozinhos; os de erro ficam até o próximo. */
export function avisar(texto: string, erro = false) {
  const id = proximo++
  avisos = [...avisos.filter((a) => !a.erro), { id, texto, erro }].slice(-3)
  mudou()
  if (erro) return
  setTimeout(() => { avisos = avisos.map((a) => (a.id === id ? { ...a, saindo: true } : a)); mudou() }, 4500)
  setTimeout(() => { avisos = avisos.filter((a) => a.id !== id); mudou() }, 5000)
}

export const confirmar = (texto: string, acao: string) =>
  new Promise<boolean>((responder) => { pergunta = { texto, acao, responder }; mudou() })

export function Avisos() {
  const lista = useSyncExternalStore(ouvir, () => avisos)
  const p = useSyncExternalStore(ouvir, () => pergunta)
  const caixa = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!p) return
    caixa.current!.returnValue = ''
    caixa.current!.showModal()
  }, [p])

  return (
    <>
      <div id="avisos" role="status" aria-live="polite">
        {lista.map((a) => (
          <p key={a.id} className={`aviso${a.erro ? ' aviso-erro' : ''}${a.saindo ? ' saindo' : ''}`}>{a.texto}</p>
        ))}
      </div>
      <dialog ref={caixa} className="confirmar" aria-labelledby="confirmar-texto" onClose={() => {
        p?.responder(caixa.current!.returnValue === 'sim')
        pergunta = null
        mudou()
      }}>
        <p id="confirmar-texto">{p?.texto}</p>
        <form method="dialog">
          <button value="nao" className="botao botao-leve">Voltar</button>
          <button value="sim" className="botao botao-perigo">{p?.acao}</button>
        </form>
      </dialog>
    </>
  )
}
