import { useState } from 'react'
import { supabase } from '../comune/supabase'
import { serataCambiata } from '../comune/serata'
import type { Serata } from '../comune/tipi'

export type Comando = (cambi: Partial<Serata>) => Promise<void>

/** Cambia lo stato della serata. L'errore resta finché un comando non riesce. */
export function useComando(): { comanda: Comando; errore: string | null } {
  const [errore, setErrore] = useState<string | null>(null)
  const comanda: Comando = async (cambi) => {
    const { data, error } = await supabase.from('serata').update(cambi).eq('id', 1).select('*')
    if (data?.[0]) serataCambiata(data[0] as Serata)
    setErrore(error || !data?.length ? 'Comando non arrivato. Riprova.' : null)
  }
  return { comanda, errore }
}
