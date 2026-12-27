import { useEffect, useRef } from 'react'
import { supabase } from '../comune/supabase'
import { adesso } from '../comune/orologio'

/** Ogni 20 secondi il telefono dice alla regia che c'è, cosa sta mostrando e quanto è lenta la sua rete. */
export function usePresenza(profilo_id: string | undefined, modulo: string) {
  const rete = useRef<number | null>(null)
  useEffect(() => {
    if (!profilo_id) return
    const manda = async () => {
      if (document.visibilityState !== 'visible') return
      const inizio = performance.now()
      const { error } = await supabase.from('presenze').upsert({ profilo_id, modulo, rete_ms: rete.current, visto_il: new Date(adesso()).toISOString() })
      rete.current = error ? null : Math.round(performance.now() - inizio)
    }
    manda()
    const t = window.setInterval(manda, 20_000)
    document.addEventListener('visibilitychange', manda)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', manda) }
  }, [profilo_id, modulo])
}
