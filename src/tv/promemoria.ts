import { useEffect, useRef, useState } from 'react'
import { supabase } from '../comune/supabase'
import { adesso, mancano } from '../comune/orologio'
import { usePonte } from '../moduli/fotten/ponte'
import type { Serata } from '../comune/tipi'

const NORMALE_S = 20
/** Durante lo Squizz è più corto: nel frattempo la domanda dopo aspetta. */
const SQUIZZ_S = 8
/** Un promemoria rimandato da una domanda resta valido fino a due minuti dopo la sua ora. */
const RIMANDATO_S = 120

/**
 * Minuti da annunciare in TV adesso, o null. Non copre mai una domanda: durante lo Squizz chiede al server un posto
 * tra una domanda e l'altra, e il server fa slittare la prossima.
 */
export function usePromemoria(serata: Serata | null, ora: number): number | null {
  const [mostra, setMostra] = useState<{ minuti: number; da: number; a: number } | null>(null)
  const fatti = useRef(new Set<number>())
  const rimandato = useRef<number | null>(null)
  const chiesto = useRef(0)
  const secondi = serata ? mancano(serata.mezzanotte, ora).totale_s : null
  const squizz = serata?.modulo === 'squizz'

  const { occupata: combattono } = usePonte()

  useEffect(() => { fatti.current.clear(); rimandato.current = null; setMostra(null) }, [serata?.mezzanotte])

  useEffect(() => {
    if (!serata || secondi === null || (mostra && ora < mostra.a)) return
    const dovuto = [...serata.promemoria_min].sort((a, b) => a - b).find((m) => !fatti.current.has(m) && secondi <= m * 60
      // Durante lo Squizz lo tiene a mente il server: una TV ricaricata mentre aspettava non lo perde, e uno già visto non torna.
      && secondi > m * 60 - (squizz || rimandato.current === m ? RIMANDATO_S : NORMALE_S))
    if (dovuto === undefined) return
    // Un incontro di Fotten dura circa due minuti: si aspetta che finisca, ma non oltre.
    if (combattono && secondi > dovuto * 60 - RIMANDATO_S + SQUIZZ_S) {
      rimandato.current = dovuto
      return
    }
    if (!squizz) {
      fatti.current.add(dovuto)
      return setMostra({ minuti: dovuto, da: ora, a: ora + (rimandato.current === dovuto ? SQUIZZ_S : secondi - dovuto * 60 + NORMALE_S) * 1000 })
    }
    rimandato.current = dovuto
    if (Date.now() - chiesto.current < 700) return
    chiesto.current = Date.now()
    supabase.rpc('squizz_promemoria', { durata_s: SQUIZZ_S, minuti: dovuto }).then(({ data }) => {
      if (!data || fatti.current.has(dovuto)) return
      fatti.current.add(dovuto)
      const da = Math.max(adesso(), Date.parse(data as string))
      setMostra({ minuti: dovuto, da, a: Date.parse(data as string) + SQUIZZ_S * 1000 })
    }, () => undefined)
  }, [serata, secondi, squizz, combattono, mostra, ora])

  return mostra && ora >= mostra.da && ora < mostra.a ? mostra.minuti : null
}
