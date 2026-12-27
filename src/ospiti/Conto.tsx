import { supabase } from '../comune/supabase'
import { useDiretta } from '../comune/diretta'
import { useClassifica } from '../comune/serata'

/** Punti e lire di chi tiene il telefono, sempre visibili in alto. */
export function Conto({ chi }: { chi: string }) {
  const punti = useClassifica()?.find((r) => r.profilo_id === chi)
  const [lire] = useDiretta(['lire', 'punti'], async () => {
    const { data } = await supabase.from('portafogli').select('lire').eq('profilo_id', chi).maybeSingle()
    return data ? (data.lire as number) : null
  }, 10_000)
  return (
    <p className="conto">
      <span><b className="giallo">{punti?.totale ?? '...'}</b> punti{punti && punti.totale !== 0 && `, ${punti.posto}°`}</span>
      <span><b className="verde">{lire?.toLocaleString('it-IT') ?? '...'}</b> £</span>
    </p>
  )
}
