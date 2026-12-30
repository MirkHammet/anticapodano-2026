import type { ReactNode } from 'react'
import { Palco } from '../comune/Palco'
import { oraItaliana, useAdesso } from '../comune/orologio'
import { useSerata } from '../comune/serata'
import { Bandierina, Icona } from '../comune/win98/Win98'

/** Scrivania di Windows 98 a tutta TV, con la barra in fondo. */
export function Schermo98({ attivita, children }: { attivita: { icona: string; nome: string }; children: ReactNode }) {
  const ora = useAdesso(1000)
  const { serata } = useSerata()
  return (
    <Palco>
      <div className="w98 w98-tv w98-scrivania">
        {children}
        <footer className="w98-barra">
          <span className="w98-start"><Bandierina />Start</span>
          <span className="w98-attivita attiva"><Icona nome={attivita.icona} />{attivita.nome}</span>
          {serata?.prova && <span className="w98-attivita in-prova">MODALITÀ TEST</span>}
          <span className="w98-vassoio">{serata?.anno && <><Icona nome="calendario" /><b className="tv-anno">{serata.anno}</b></>}{oraItaliana(ora)}</span>
        </footer>
      </div>
    </Palco>
  )
}
