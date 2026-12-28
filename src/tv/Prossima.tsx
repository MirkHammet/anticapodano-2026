import { Cromo, Riquadro } from '../comune/ps1/Ps1'
import { SchermoPs1 } from '../comune/ps1/SchermoPs1'
import { useScaletta } from '../comune/scaletta'

/** Manda avanti la catena dell'anno e, finita un'attività, dice cosa arriva: così nessuno molla il telefono. */
export function Prossima({ nascosta }: { nascosta: boolean }) {
  const c = useScaletta(2_500)
  if (nascosta || !c?.prossimo || c.tra === null || c.tra > 15) return null
  return <SchermoPs1 sopra className="tv-annuncio piccolo"><Riquadro><p>{c.tra ? `Tra ${c.tra} s` : 'Si parte'}</p><Cromo come="h2">{c.prossimo.nome}</Cromo></Riquadro></SchermoPs1>
}
