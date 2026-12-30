import { useEffect } from 'react'
import { useFacce } from '../../comune/facce'
import { Figura } from '../../comune/figura/Figura'
import { useAdesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { Cromo, Riquadro } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import sipario from '../../comune/ps1/scene/sipario.webp'
import { useGadget } from './motore'
import './gadget.css'

/** Come sul server: la presentazione dell'anno nuovo parte dieci secondi dopo il cambio. */
const DURATA_MS = 10_000

/** In TV, appena si cambia anno: chi era in testa alla classifica e vince il gacha. Che sia già consegnato o in coda non importa, il pezzo non si vede. */
export function CambioAnno({ inScena }: { inScena?: (v: boolean) => void }) {
  const g = useGadget()
  const { nome } = usePersone()
  const ora = useAdesso(500)
  const premio = g && [...g.consegnate, ...g.coda].find((p) => p.gioco === 'anno' && ora - Date.parse(p.vinta_il) < DURATA_MS)
  const si = !!premio
  const avatar = useFacce(premio?.profilo_id ?? '-')?.[premio?.profilo_id ?? '']?.avatar
  useEffect(() => { inScena?.(si) }, [si, inScena])
  if (!premio) return null
  return (
    <SchermoPs1 sopra fondale={sipario} className="ga-tv ga-anno">
      {avatar && <Figura chi={premio.profilo_id} immagine={avatar} posa="esulta" />}
      <Riquadro key={premio.id}>
        <p>{premio.motivo}</p>
        <Cromo come="h2">{nome(premio.profilo_id)}</Cromo>
        <Cromo className="giallo">Vince un gacha!</Cromo>
      </Riquadro>
    </SchermoPs1>
  )
}
