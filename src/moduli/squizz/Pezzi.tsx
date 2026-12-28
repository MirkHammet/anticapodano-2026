import type { CSSProperties } from 'react'
import { Icona, Led, due } from '../../comune/win98/Win98'
import type { Fase, Round, Stato } from './motore'

export const LETTERE = ['a', 'b', 'c', 'd']
const HOUSTON = 'Ogay, il prezzo è Houston'

export const nomeSquizz = (anno: number | null) => `Squizz ${anno === 0 ? 'fuori serie' : anno === 1 ? 'videogiochi' : anno ?? ''}`.trim()
export const titoloRound = (r: Round) => (r.tipo === 'prezzo' ? HOUSTON : nomeSquizz(r.anno))
export const iconaRound = (r: Round) => ({ domanda: 'punto', prezzo: 'monete', brano: 'nota', cartone: 'tv', videogioco: 'pad', colonna: 'cassetta', citazione: 'megafono' })[r.tipo]
export const testoRound = (r: Round) => (r.tipo === 'prezzo' ? `Quanto costava? ${r.testo}` : r.tipo === 'citazione' ? `«${r.testo}»` : r.testo)
/** Una battuta da sola non è una domanda: sopra c'è scritto cosa si cerca. */
export const CITAZIONE = 'In che film lo dicono?'
/** Quante domande ha la serie, se è una serie normale. L'anno zero ne ha dieci. */
export const inSerie = (r: Round, s: Stato) => (r.anno > 1 && r.posizione <= 30 && s.extra === null ? (r.anno === 1989 ? 10 : s.quante) : null)
export const secondiPrecisi = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`

/** Intestazione da campo minato: risposte arrivate, faccina, secondi. */
export function Cruscotto({ risposte, secondi, fase, bene, alto, didascalie }: { risposte: number; secondi: number | null; fase: Fase; bene?: boolean; alto: number; didascalie?: [string, string] }) {
  const faccia = fase === 'esito' ? (bene ? 'cool' : 'ko') : fase === 'conti' || (fase === 'rispondi' && (secondi ?? 9) <= 5) ? 'oh' : 'ok'
  return (
    <div className="sq-cruscotto">
      <span><Led testo={due(risposte)} alto={alto} nome="Risposte" />{didascalie && <small>{didascalie[0]}</small>}</span>
      <span className="sq-faccia"><Icona nome={`faccina_${faccia}`} lato={alto >= 60 ? 52 : 26} /></span>
      <span>{didascalie && <small>{didascalie[1]}</small>}<Led testo={due(secondi)} alto={alto} nome="Secondi" /></span>
    </div>
  )
}

const SKIN = Object.values(import.meta.glob<string>('./skin/*.webp', { eager: true, import: 'default', query: '?url' }))

/** Lettore musicale: una pelle diversa a ogni brano. Non dice niente sul brano. */
export function Lettore({ round }: { round: Round }) {
  return <div className="sq-lettore" role="img" aria-label="Lettore musicale" style={{ '--skin': `url("${SKIN[(round.id * 7) % SKIN.length]}")` } as CSSProperties} />
}
