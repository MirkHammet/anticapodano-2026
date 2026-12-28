import { dataItaliana, oraItaliana, useAdesso } from './orologio'
import { useSerata } from './serata'

/** La riga in alto del Televideo: numero di pagina, titolo, data e ora. */
export function Testata({ pagina, secondi, anno }: { pagina: number; secondi?: boolean; anno?: number | null }) {
  const ora = useAdesso(500)
  const { serata } = useSerata()
  return (
    <header className="testata">
      <span>{pagina}</span>
      {serata?.prova ? <span className="in-prova">MODALITÀ TEST</span> : <span className="giallo">ANTICAPODANO{anno ? ` ${anno}` : ''}</span>}
      <span className="verde testata-data">{dataItaliana(ora)}</span>
      <span>{oraItaliana(ora, secondi)}</span>
    </header>
  )
}
