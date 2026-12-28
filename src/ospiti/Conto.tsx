import { supabase } from '../comune/supabase'
import { useDiretta } from '../comune/diretta'
import { useClassifica } from '../comune/serata'
import { migliaia } from '../moduli/squizz/motore'

/** Punti e lire di chi tiene il telefono. */
export function useConto(chi: string | undefined) {
  const classifica = useClassifica()
  const riga = classifica?.find((r) => r.profilo_id === chi)
  const [lire] = useDiretta(['lire', 'punti'], async () => {
    if (!chi) return null
    const { data } = await supabase.from('portafogli').select('lire').eq('profilo_id', chi).maybeSingle()
    return data ? (data.lire as number) : null
  }, 10_000)
  return {
    quanti: classifica?.length,
    punti: riga ? riga.totale : null,
    posto: riga && riga.totale !== 0 ? riga.posto : null,
    lire: lire === null ? null : lire < 0 ? `-${migliaia(-lire)}` : migliaia(lire),
  }
}
export type Conto = ReturnType<typeof useConto>
