import type { ReactNode } from 'react'
import { Palco } from '../Palco'
import { useSerata } from '../serata'
import { Cromo } from './Ps1'
import './ps1.css'

/** Schermo da videogioco a tutta TV: una scena dietro e i comandi davanti, a misure fisse. */
export function SchermoPs1({ fondale, className = '', sopra, children }: { fondale?: string; className?: string; sopra?: boolean; children: ReactNode }) {
  const { serata } = useSerata()
  return (
    <Palco className={sopra ? 'sopra' : ''}>
      <div className={`ps1 ps1-tv ${className}`}>
        {fondale && <img className="fondale" src={fondale} alt="" />}
        {children}
        {serata?.anno && (!sopra || fondale) && <Cromo k="i" className="tv-anno ps1-anno">{serata.anno}</Cromo>}
        {serata?.prova && (!sopra || fondale) && <p className="in-prova">MODALITÀ TEST</p>}
      </div>
    </Palco>
  )
}
