import type { CSSProperties } from 'react'
import disegno from '../../comune/ps1/scene/macchina.webp'

/** Quando il gacha è uscito dallo sportello: da qui in poi lo si può mostrare grande. */
export const MACCHINA_MS = 3_000

/** La macchina che parte: gira la manopola, i gacha ballano nella vetrina e uno rotola fuori dallo sportello. Riempie il contenitore in larghezza. */
export function Macchina({ colore }: { colore?: string }) {
  return (
    <div className="ga-macchina" style={colore ? ({ '--serie': colore } as CSSProperties) : undefined} aria-hidden>
      <img src={disegno} alt="" />
      <img className="vetrina" src={disegno} alt="" />
      <img className="manopola" src={disegno} alt="" />
      <i className="uscito" />
    </div>
  )
}
