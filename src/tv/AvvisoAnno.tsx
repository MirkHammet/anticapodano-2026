import { useEffect, useState } from 'react'
import { ANNI, scattoAnno, useAnniATempo } from '../comune/anniATempo'
import { adesso } from '../comune/orologio'
import { Palco } from '../comune/Palco'
import { useSerata } from '../comune/serata'
import type { Serata } from '../comune/tipi'
import { Avviso, Finestra } from '../comune/win98/Win98'

const DURATA_MS = 15_000
/** Un attimo d'attesa prima di comparire: se nello stesso istante parte un promemoria o una domanda, passano loro. */
const ATTESA_MS = 700

const CASSETTO = 'tv-anno-visto'
type Visto = { chiave: string; anno: number }
/** Prova e festa, o un'ora di partenza nuova, ricominciano da capo. */
const chiaveDi = (s: Serata | null) => `${s?.prova} ${s?.anni_da}`
function giaVisto(s: Serata | null): Visto {
  const chiave = chiaveDi(s)
  try {
    const v = JSON.parse(sessionStorage.getItem(CASSETTO) ?? 'null') as Visto | null
    // Con l'orologio di prova tornato indietro, ciò che deve ancora scattare si rivedrà.
    if (s && v?.chiave === chiave) return { chiave, anno: Math.min(v.anno, ANNI.filter((a) => scattoAnno(s, a) <= adesso()).at(-1) ?? 0) }
  } catch { /* navigazione privata: si rivedrà dopo una ricarica */ }
  return { chiave, anno: 0 }
}

/**
 * "È ora del 1991", una volta per scatto. Con `ferma` aspetta, e se viene interrotto ricomincia: mai sopra una domanda, un lotto, un giro di Ruota o l'ultimo minuto.
 * Se intanto ne sono scattati altri si annuncia solo l'ultimo. `anno` è quello da mostrare adesso; `prenotato` tiene fermi gli altri avvisi.
 */
export function useAvvisoAnno(ferma: boolean): { anno: number | null; prima: number | null; prenotato: boolean } {
  const { serata } = useSerata()
  const coda = useAnniATempo()?.coda ?? []
  const [visto, setVisto] = useState(() => giaVisto(serata))
  const [mostra, setMostra] = useState<number | null>(null)
  const chiave = chiaveDi(serata)
  const ultimo = coda.at(-1) ?? 0
  const tocca = !ferma && ultimo > (visto.chiave === chiave ? visto.anno : 0) ? ultimo : null
  useEffect(() => {
    if (tocca === null) return
    const parte = window.setTimeout(() => setMostra(tocca), ATTESA_MS)
    const fine = window.setTimeout(() => {
      const v = { chiave, anno: tocca }
      try { sessionStorage.setItem(CASSETTO, JSON.stringify(v)) } catch { /* si rivedrà dopo una ricarica */ }
      setVisto(v)
    }, ATTESA_MS + DURATA_MS)
    return () => { clearTimeout(parte); clearTimeout(fine); setMostra(null) }
  }, [tocca, chiave])
  return { anno: tocca !== null && mostra === tocca ? tocca : null, prima: coda.length > 1 ? coda[0] : null, prenotato: tocca !== null }
}

export function AvvisoAnno({ anno, prima }: { anno: number; prima: number | null }) {
  return (
    <Palco className="sopra"><div className="tv-promemoria w98" role="status">
      <Finestra titolo="Cambio d'anno" icona="calendario" avviso>
        <Avviso icona="calendario" titolo={`È ora del ${anno}`}>{prima ? `Prima però si gioca il ${prima}.` : 'Si parte quando lo dice la regia.'}</Avviso>
      </Finestra>
    </div></Palco>
  )
}
