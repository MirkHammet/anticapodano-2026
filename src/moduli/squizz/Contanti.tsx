import type { CSSProperties } from 'react'
import { contanti, lire } from './motore'

const DISEGNI = import.meta.glob<string>('./lire/*.webp', { eager: true, import: 'default' })
/** Misure dei disegni, in pixel dell'epoca: servono per sapere quanto spazio prende la fila. */
const LARGHE: Record<number, number> = { 500000: 85, 100000: 81, 50000: 77, 10000: 69, 5000: 66, 2000: 61, 1000: 58, 500: 26, 200: 24, 100: 23, 50: 20, 20: 20, 10: 21, 5: 19, 2: 18, 1: 17 }
const SPAZIO = 6
/** Oltre cinque pezzi uguali si disegna la mazzetta e si scrive quanti sono. */
const MAZZETTA = 5
const scarto = (taglio: number) => (taglio >= 1000 ? 13 : 12)

/** Il prezzo in lire vere: tanti pezzi quanti ne servono per fare la cifra giusta. */
export function Contanti({ valore, anno, largo = 480 }: { valore: number; anno: number; largo?: number }) {
  const gruppi = contanti(valore, anno).map(([taglio, quanti]) => ({ taglio, quanti, visti: Math.min(quanti, MAZZETTA) }))
  const totale = gruppi.reduce((s, g) => s + LARGHE[g.taglio] + (g.visti - 1) * scarto(g.taglio) + SPAZIO + (g.quanti > g.visti ? 14 + String(g.quanti).length * 8 : 0), 0)
  let n = 0
  return (
    <div className="sq-contanti" role="img" aria-label={`Banconote e monete per ${lire(valore)}`} style={{ zoom: Math.min(1, largo / totale) }}>
      {gruppi.map(({ taglio, quanti, visti }) => (
        <span key={taglio}>
          {Array.from({ length: visti }, (_, i) => (
            <img key={i} src={DISEGNI[`./lire/${taglio}.webp`]} alt="" style={{ width: LARGHE[taglio] * 2, marginLeft: i ? (scarto(taglio) - LARGHE[taglio]) * 2 : 0, animationDelay: `${0.4 + n++ * 0.07}s` } as CSSProperties} />
          ))}
          {quanti > visti && <b>x{quanti.toLocaleString('it-IT')}</b>}
        </span>
      ))}
    </div>
  )
}
