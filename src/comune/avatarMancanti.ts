import { useEffect, useRef } from 'react'
import { VoltoNonTrovato, generaAvatar, type Ovale } from './avatar'
import { chiama } from './diretta'
import { immagine, useFacce, rileggiFacce } from './facce'

// Solo per TV e regia: chi genera scarica circa 33 MB di modelli. Mai importare questo file dall'app dei telefoni.

const COLORI = ['#e04a90', '#2f7de0', '#e0862f', '#2fa56a', '#7a5ad0', '#c9a21b', '#d2453d', '#1f9fae', '#8a6a4a', '#5c6bc0']
/** Ognuno ha sempre lo stesso colore di sfondo. */
const colore = (chi: string) => COLORI[[...chi].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORI.length]

export type EsitoAvatar = 'fatto' | 'senza volto' | 'errore'

/** Fa l'avatar dalla foto già salvata e lo salva. Con l'ovale non cerca il volto. */
export async function faiAvatar(chi: string, faccia: string, ovale?: Ovale): Promise<EsitoAvatar> {
  try {
    const avatar = await generaAvatar(await immagine(faccia), { ovale, sfondo: colore(chi) })
    const errore = await chiama('faccia_salva', { chi, avatar })
    rileggiFacce()
    return errore ? 'errore' : 'fatto'
  } catch (e) {
    return e instanceof VoltoNonTrovato ? 'senza volto' : 'errore'
  }
}

/** Sulla TV: appena arriva una foto senza avatar lo fa, uno alla volta, anche a festa iniziata. */
export function useAvatarMancanti(libera: boolean) {
  const facce = useFacce()
  const provate = useRef(new Map<string, number>())
  const occupata = useRef(false)
  // Tre tentativi per foto se qualcosa va storto; senza volto riconoscibile uno solo, poi ci pensa la regia.
  const prossima = libera && facce ? Object.entries(facce).find(([chi, f]) => !f.avatar && (provate.current.get(chi + f.faccia) ?? 0) < 3) : undefined
  const chi = prossima?.[0]
  const faccia = prossima?.[1].faccia
  useEffect(() => {
    if (!chi || !faccia || occupata.current) return
    occupata.current = true
    faiAvatar(chi, faccia).then((e) => {
      provate.current.set(chi + faccia, e === 'senza volto' ? 3 : (provate.current.get(chi + faccia) ?? 0) + 1)
      occupata.current = false
    })
  })
}
