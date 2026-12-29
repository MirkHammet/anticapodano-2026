import { Avviso, Finestra } from '../comune/win98/Win98'
import { Palco } from '../comune/Palco'
import { testoPromemoria } from '../comune/orologio'

const frase = (t: string) => t.charAt(0) + t.slice(1).toLowerCase()

/** Il promemoria della mezzanotte. Al centro solo nello Squizz, dove ha un posto tutto suo tra due domande. */
export function Promemoria({ minuti, alCentro }: { minuti: number; alCentro: boolean }) {
  return (
    <Palco className="sopra"><div className={`tv-promemoria w98 ${alCentro ? 'al-centro' : ''}`} role="status">
      <Finestra titolo="Promemoria" icona="calendario" avviso>
        <Avviso icona="orologio" titolo={frase(testoPromemoria(minuti))}>{alCentro ? '31/12/1999, ore 24:00. Il gioco riprende da solo.' : '31/12/1999, ore 24:00.'}</Avviso>
      </Finestra>
    </div></Palco>
  )
}
