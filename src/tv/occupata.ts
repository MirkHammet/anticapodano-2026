import { useDiretta } from '../comune/diretta'
import { adesso } from '../comune/orologio'
import { supabase } from '../comune/supabase'

/** Vero mentre la TV mostra qualcosa che non si copre: una domanda, un lotto aperto, la ruota che gira, un voto, le pagine di un anno. */
export function useOccupata(modulo: string): boolean {
  const [stato] = useDiretta(['squizz_stato', 'asta_lotti', 'rota_giri'], async () => {
    if (modulo === 'squizz') {
      const { data } = await supabase.from('squizz_stato').select('attivo').eq('id', 1).maybeSingle()
      return data && { modulo, si: !!data.attivo }
    }
    if (modulo === 'asta') {
      const { data } = await supabase.from('asta_lotti').select('id').eq('stato', 'aperto').limit(1)
      return data && { modulo, si: data.length > 0 }
    }
    if (modulo === 'rota') {
      const { data } = await supabase.from('rota_giri').select('id').gt('fermo_il', new Date(adesso() - 4_000).toISOString()).limit(1)
      return data && { modulo, si: data.length > 0 }
    }
    return { modulo, si: modulo === 'icone' || modulo === 'anni' }
  }, 2_000)
  // Finché non si sa, meglio non coprire.
  return stato?.modulo !== modulo || stato.si
}
