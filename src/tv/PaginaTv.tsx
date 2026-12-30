import type { ReactNode } from 'react'
import { Palco } from '../comune/Palco'
import { Foglio, Fondo, T } from '../comune/televideo/Teletext'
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
          {/* Con l'anno in corso la data lascia il giorno della settimana: la riga è di 40 caselle. */}
          {serata?.anno ? <><Fondo r={0} c={18.5} colonne={5} tinta="ciano" /><T r={0} c={19} tinta="nero" className="tv-anno">{serata.anno}</T><T r={0} c={25} tinta="verde">{dataItaliana(ora).split(' ').slice(1).join(' ')}</T></>
            : <T r={0} c={19} tinta="verde">{dataItaliana(ora)}</T>}
          <T r={0} fine={40}>{oraItaliana(ora, true)}</T>
          {children}
        </Foglio>
      </div>
    </Palco>
  )
}
