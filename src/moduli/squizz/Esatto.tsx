import { Icona } from '../../comune/win98/Win98'

/**
 * Prezzo esatto, alla lira: complimenti, poi se ne va da sola. Riempie il riquadro che la contiene (con `position: relative`):
 * sul telefono la finestra, in TV solo la colonna dell'oggetto, mai la classifica. In TV dice anche chi.
 */
export function Esatto({ chi, premio }: { chi?: string; premio: string }) {
  return (
    <div className={`sq-esatto ${chi ? 'grande' : ''}`} role="status">
      <i aria-hidden />
      <div>
        <Icona nome="monete" lato={chi ? 96 : 64} />
        <b>PREZZO ESATTO!</b>
        {chi && <strong>{chi}</strong>}
        <span>Alla lira. {premio}</span>
      </div>
    </div>
  )
}
