import { creaFonte } from './diretta'
import { supabase } from './supabase'

export type Portafoglio = { profilo_id: string; nome: string; lire: number; ha_vinto: boolean }

/** Le lire di tutti, dal più ricco. Le usano barra del telefono, asta e missioni: una lettura per tutti. */
export const portafogli = creaFonte(['lire', 'punti', 'asta_lotti', 'asta_stato', 'profili'], async () => {
  const { data } = await supabase.from('portafogli').select('*').order('lire', { ascending: false }).order('nome')
  return data as Portafoglio[] | null
}, { ogniMs: 6_000, raccogliMs: 500 })
