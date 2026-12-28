import type { ReactNode } from 'react'
import { Palco } from '../comune/Palco'
import { Foglio, T } from '../comune/televideo/Teletext'
import { dataItaliana, oraItaliana, useAdesso } from '../comune/orologio'
import { useSerata } from '../comune/serata'

/** Pagina di Televideo a tutta TV: 40 colonne per 25 righe, la riga 0 è la testata. */
export function PaginaTv({ pagina, className, children }: { pagina: number; className?: string; children: ReactNode }) {
  const ora = useAdesso(500)
  const { serata } = useSerata()
  return (
    <Palco>
      <div className={`tt-tv ${className ?? ''}`}>
        <Foglio>
          <T r={0}>{pagina}</T>
          {serata?.prova ? <T r={0} c={5} className="in-prova">MODALITÀ TEST</T> : <T r={0} c={5} tinta="giallo">ANTICAPODANO</T>}
          <T r={0} c={19} tinta="verde">{dataItaliana(ora)}</T>
          <T r={0} fine={40}>{oraItaliana(ora, true)}</T>
          {children}
        </Foglio>
      </div>
    </Palco>
  )
}
