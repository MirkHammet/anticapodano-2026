import { useFonte } from '../comune/diretta'
import { portafogli } from '../comune/portafogli'
import { useClassifica } from '../comune/serata'
import { migliaia } from '../moduli/squizz/motore'

/** Punti e lire di chi tiene il telefono. */
export function useConto(chi: string | undefined) {
  const classifica = useClassifica()
  const riga = classifica?.find((r) => r.profilo_id === chi)
  const lire = useFonte(portafogli)[0]?.find((p) => p.profilo_id === chi)?.lire ?? null
  return {
    quanti: classifica?.length,
    punti: riga ? riga.totale : null,
    posto: riga && riga.totale !== 0 ? riga.posto : null,
    lire: lire === null ? null : lire < 0 ? `-${migliaia(-lire)}` : migliaia(lire),
  }
}
export type Conto = ReturnType<typeof useConto>
