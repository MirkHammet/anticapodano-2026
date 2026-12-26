import { dataItaliana, oraItaliana, useAdesso } from './orologio'

/** La riga in alto del Televideo: numero di pagina, titolo, data e ora. */
export function Testata({ pagina, secondi }: { pagina: number; secondi?: boolean }) {
  const ora = useAdesso(500)
  return (
    <header className="testata">
      <span>{pagina}</span>
      <span className="giallo">ANTICAPODANO</span>
      <span className="verde testata-data">{dataItaliana(ora)}</span>
      <span>{oraItaliana(ora, secondi)}</span>
    </header>
  )
}
