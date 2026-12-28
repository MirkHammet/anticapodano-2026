import { useRef, useState, type PointerEvent } from 'react'
import leva from '../../comune/ps1/scene/leva.webp'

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
  // Nove pose in una griglia tre per tre, dalla leva alzata a quella in fondo.
  const posa = Math.round((giu / CORSA) * 8)
  return (
    <div className="rota-scena">
      <div className="rota-pomello" aria-hidden style={{ backgroundImage: `url(${leva})`, backgroundPosition: `${(posa % 3) * 50}% ${Math.floor(posa / 3) * 50}%` }}
        onPointerDown={(e) => { if (attiva) { e.currentTarget.setPointerCapture(e.pointerId); presa.current = { y: e.clientY, t: performance.now() } } }}
        onPointerMove={muovi} onPointerUp={lascia} onPointerCancel={lascia}>
        {!giu && <><i /><i /></>}
      </div>
    </div>
  )
}
