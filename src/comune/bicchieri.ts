import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

/**
 * Chi ha detto di avere il bicchiere pieno, nell'ultimo minuto. Vive solo nella diretta, senza tabelle:
 * se la diretta non va, il conto alla rovescia funziona lo stesso e i bicchieri non si vedono.
 */
export function useBicchieri(chi?: string): { pieni: number; riempi: () => void } {
  const [pieni, setPieni] = useState(0)
  const canale = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const pieno = useRef(false)
  useEffect(() => {
    const c = supabase.channel('bicchieri', { config: { presence: { key: chi ?? 'tv' } } })
    canale.current = c
    c.on('presence', { event: 'sync' }, () => setPieni(Object.values(c.presenceState<{ pieno?: boolean }>()).filter((v) => v.some((x) => x.pieno)).length))
    c.subscribe((stato) => { if (stato === 'SUBSCRIBED' && pieno.current) c.track({ pieno: true }) })
    return () => { supabase.removeChannel(c) }
  }, [chi])
  return { pieni, riempi: () => { pieno.current = true; canale.current?.track({ pieno: true }) } }
}
