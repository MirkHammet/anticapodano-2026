import { useState } from 'react'
import { chiama, creaFonte, useFonte } from '../../comune/diretta'
import { supabase } from '../../comune/supabase'
import { PAGINE } from './testi'

// "Come funziona": le pagine le manda avanti la regia, la TV mostra quella che dice il server.

const tutorial = creaFonte(['tutorial_stato'], async () =>
  (await supabase.from('tutorial_stato').select('pagina').eq('id', 1).maybeSingle()).data as { pagina: number } | null, { ogniMs: 3_000 })

/** La pagina in TV, da 1. Null finché non si sa. */
export function useTutorial(): number | null {
  const [s] = useFonte(tutorial)
  return s && Math.min(PAGINE.length, Math.max(1, s.pagina))
}

export function useComandoTutorial() {
  const [errore, setErrore] = useState<string | null>(null)
  const [invio, setInvio] = useState(false)
  const fai = async (azione: 'apri' | 'pagina', valori: Record<string, unknown> = {}) => {
    setInvio(true)
    setErrore(await chiama('tutorial_regia', { azione, valori }))
    setInvio(false)
    tutorial.ricarica()
  }
  return { fai, errore, invio }
}

/** Una frase più larga dello schermo va a capo tra due parole. */
export function aCapo(testo: string, largo: number): string[] {
  const righe: string[] = []
  for (const parola of testo.split(' ')) {
    const ultima = righe.at(-1)
    if (ultima !== undefined && ultima.length + 1 + parola.length <= largo) righe[righe.length - 1] = `${ultima} ${parola}`
    else righe.push(parola)
  }
  return righe
}
