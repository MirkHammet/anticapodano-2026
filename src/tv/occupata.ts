import { creaFonte, useFonte } from '../comune/diretta'
import { useAdesso } from '../comune/orologio'
import { useSuona } from '../moduli/fotten/motore'
import { supabase } from '../comune/supabase'

const giochi = creaFonte(['squizz_stato', 'asta_lotti', 'rota_giri'], async () => {
  const [s, a, r] = await Promise.all([
    supabase.from('squizz_stato').select('attivo').eq('id', 1).maybeSingle(),
    supabase.from('asta_lotti').select('id').eq('stato', 'aperto').limit(1),
    supabase.from('rota_giri').select('fermo_il').eq('annullato', false).order('id', { ascending: false }).limit(1),
  ])
  return s.data && a.data && r.data && { squizz: !!s.data.attivo, asta: a.data.length > 0, ferma_il: r.data[0] ? Date.parse(r.data[0].fermo_il) : 0 }
}, { ogniMs: 2_000 })

/** Vero mentre la TV mostra qualcosa che non si copre: una domanda, un lotto aperto, la ruota che gira, un voto, un incontro di Fotten, le pagine di un anno. */
export function useOccupata(modulo: string): boolean {
  const [g] = useFonte(giochi)
  const ora = useAdesso(500)
  const fotten = useSuona(modulo)
  if (fotten) return true
  if (modulo === 'icone' || modulo === 'anni') return true
  if (!['squizz', 'asta', 'rota'].includes(modulo)) return false
  // Finché non si sa, meglio non coprire.
  return !g || (modulo === 'squizz' ? g.squizz : modulo === 'asta' ? g.asta : ora < g.ferma_il + 4_000)
}
