import { useRef, useState, type PointerEvent } from 'react'

const CORSA = 200

/** Si trascina giù fino in fondo; più veloce il gesto, più forte il giro. Chi non ci riesce ha il tasto. */
export function Leva({ attiva, tira }: { attiva: boolean; tira: (forza: number) => void }) {
  const [giu, setGiu] = useState(0)
  const presa = useRef<{ y: number; t: number } | null>(null)
  const muovi = (e: PointerEvent) => { if (presa.current) setGiu(Math.min(CORSA, Math.max(0, e.clientY - presa.current.y))) }
  const lascia = () => {
    if (!presa.current) return
    const ms = performance.now() - presa.current.t
    presa.current = null
    if (giu > CORSA * 0.8) {
      navigator.vibrate?.(120)
      tira(Math.min(1, Math.max(0, 1.2 - ms / 1000)))
    }
    setGiu(0)
  }
  return (
    <div className="rota-leva">
      <div className="rota-binario" style={{ height: CORSA + 72 }}>
        <div className="rota-pomello" aria-hidden style={{ transform: `translateY(${giu}px)` }}
          onPointerDown={(e) => { if (attiva) { e.currentTarget.setPointerCapture(e.pointerId); presa.current = { y: e.clientY, t: performance.now() } } }}
          onPointerMove={muovi} onPointerUp={lascia} onPointerCancel={lascia} />
      </div>
      <p>Tira giù la leva fino in fondo</p>
      <button className="discreto" disabled={!attiva} onClick={() => tira(0.5)}>Oppure tocca qui</button>
    </div>
  )
}
