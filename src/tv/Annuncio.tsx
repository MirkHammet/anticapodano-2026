import { Cromo, Riquadro } from '../comune/ps1/Ps1'
import { SchermoPs1 } from '../comune/ps1/SchermoPs1'
import tavola from '../comune/ps1/scene/tavola.webp'
import premio from '../comune/ps1/scene/premio.webp'

const MANGIARE = /tavol|cena|mangi|pranz|pizz|dolc|lasagn|cotechin|lenticch|brindi|bere|vino|panettone|pandoro/i

/** Annuncio della regia: a tutto schermo, o solo la finestra in basso se c'è un gioco che non si può coprire. */
export function Annuncio({ testo, piccolo }: { testo: string; piccolo: boolean }) {
  return (
    <SchermoPs1 sopra fondale={piccolo ? undefined : MANGIARE.test(testo) ? tavola : premio} className={`tv-annuncio ${piccolo ? 'piccolo' : ''}`}>
      <Riquadro><p>La regia</p><Cromo come="h2" className={testo.length > 34 ? 'lungo' : ''}>{testo}</Cromo></Riquadro>
    </SchermoPs1>
  )
}
