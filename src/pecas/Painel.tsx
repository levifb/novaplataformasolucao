import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

/** Gaveta no computador, folha que sobe no celular e fecha puxando para baixo. */
export function Painel({ aberto, fechar, children }: { aberto: boolean; fechar: () => void; children: ReactNode }) {
  const caixa = useRef<HTMLDialogElement>(null)
  const inicio = useRef<{ y: number; t: number } | null>(null)
  // Ao fechar, o conteúdo fica até a animação de saída terminar.
  const [ultimo, setUltimo] = useState<ReactNode>(null)
  if (aberto && ultimo !== children) setUltimo(children)

  useEffect(() => {
    const d = caixa.current!
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])

  function soltar(e: PointerEvent) {
    if (!inicio.current) return
    const distancia = e.clientY - inicio.current.y
    const velocidade = distancia / Math.max(1, e.timeStamp - inicio.current.t)
    inicio.current = null
    const d = caixa.current!
    d.style.transition = ''
    void d.offsetHeight // aplica a transição antes de soltar a posição
    d.style.translate = ''
    if (e.type === 'pointerup' && (distancia > 120 || velocidade > 0.6)) fechar()
  }

  return (
    <dialog ref={caixa} className="painel" aria-label="Detalhes" onClose={fechar}
      onClick={(e) => { if (e.target === caixa.current) fechar() }}>
      <div className="painel-puxador" onPointerUp={soltar} onPointerCancel={soltar}
        onPointerDown={(e) => {
          if ((e.target as Element).closest('button') || !matchMedia('(max-width: 720px)').matches) return
          inicio.current = { y: e.clientY, t: e.timeStamp }
          e.currentTarget.setPointerCapture(e.pointerId)
          caixa.current!.style.transition = 'none'
        }}
        onPointerMove={(e) => {
          if (inicio.current) caixa.current!.style.translate = `0 ${Math.max(0, e.clientY - inicio.current.y)}px`
        }}>
        <button type="button" className="painel-fechar" onClick={fechar}>Fechar</button>
      </div>
      {aberto ? children : ultimo}
    </dialog>
  )
}
