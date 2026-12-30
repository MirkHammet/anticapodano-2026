import { Icona } from '../../comune/win98/Win98'

/** Prezzo esatto, alla lira: complimenti sopra a tutto, poi se ne va da sola. In TV dice anche chi. */
export function Esatto({ chi, premio }: { chi?: string; premio: string }) {
  return (
    <div className={`sq-esatto ${chi ? 'grande' : ''}`} role="status">
      <i aria-hidden />
      <div>
        <Icona nome="monete" lato={chi ? 128 : 64} />
        <b>PREZZO ESATTO!</b>
        {chi && <strong>{chi}</strong>}
        <span>Alla lira. {premio}</span>
      </div>
    </div>
  )
}
