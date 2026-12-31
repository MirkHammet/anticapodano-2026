import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useGenerale } from '../../comune/musica'
import { adesso } from '../../comune/orologio'
import { silenzio } from '../../comune/suono'
import { comandaSquizz, type Fase, type Round } from './motore'
import { pronto } from './sonda'

// Gli estratti restano sul Mac, nessuno li carica in rete: aperta dal Mac la TV li trova da sola (vite.config.ts), altrimenti si sceglie la cartella.
// Hanno nomi in codice, quindi né la cartella né questa pagina svelano i titoli.

/** Nome del file: il file scelto a mano, o l'indirizzo sul Mac. */
const estratti = new Map<string, File | string>()
let quanti = 0
const ascolta = new Set<() => void>()

export function scegliEstratti(lista: FileList | null) {
  estratti.clear()
  for (const f of lista ?? []) if (/\.(mp3|m4a)$/i.test(f.name) && !f.name.startsWith('.')) estratti.set(f.name, f)
  quanti = estratti.size
  ascolta.forEach((a) => a())
}

/** La TV è aperta dalla copia sul Mac, non dal sito. */
export const dalMac = ['127.0.0.1', 'localhost'].includes(location.hostname)

/** Chiede al Mac gli estratti che ha accanto all'app. Online non risponde nessuno, e si sceglie la cartella. */
export async function trovaEstratti() {
  const base = `${import.meta.env.BASE_URL}estratti/`
  const nomi = await fetch(base).then((r) => (r.ok ? r.json() : [])).catch(() => []) as string[]
  if (quanti || !Array.isArray(nomi)) return
  for (const n of nomi) estratti.set(n, base + n)
  quanti = estratti.size
  ascolta.forEach((a) => a())
}

export const useQuantiEstratti = () =>
  useSyncExternalStore((a) => { ascolta.add(a); return () => ascolta.delete(a) }, () => quanti)

/** Dice al server se può usare i brani. Senza cartella partono le domande di riserva. */
export function useAnnunciaEstratti() {
  const n = useQuantiEstratti()
  useEffect(() => { comandaSquizz('brani', { pronti: n > 0 }) }, [n])
}

/** Carica l'estratto appena arriva la domanda, mentre la si legge; parte esatto col via e si spegne con una breve sfumata. */
export function useEstratto(round: Round | null, fase: Fase) {
  const file = (round && (fase === 'pronti' || fase === 'rispondi') && round.file) || null
  const via = round ? Date.parse(round.inizia_il) : 0
  const id = round?.id ?? 0
  const generale = useGenerale()
  const volume = useRef(generale)
  volume.current = generale
  const suona = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    const dato = file ? estratti.get(file) : undefined
    if (!dato) return
    const indirizzo = typeof dato === 'string' ? dato : URL.createObjectURL(dato)
    const audio = new Audio(indirizzo)
    audio.preload = 'auto'
    const inizio = performance.now()
    audio.oncanplaythrough = () => { audio.oncanplaythrough = null; pronto('brano', id, performance.now() - inizio) }
    audio.volume = volume.current
    suona.current = audio
    // Da quando si legge la domanda a quando il brano si è spento, dalla TV esce solo lui.
    const libera = silenzio('tutto')
    audio.load()
    // Non al prossimo ridisegno della pagina: allo scadere preciso. Chi ricarica a metà domanda lo sente dal punto giusto.
    const parte = window.setTimeout(() => {
      const passati = (adesso() - via) / 1000
      if (passati > 1) audio.currentTime = passati
      audio.play().catch(() => undefined)
    }, Math.max(0, via - adesso()))
    return () => {
      clearTimeout(parte)
      suona.current = null
      const t = window.setInterval(() => {
        audio.volume = Math.max(0, audio.volume - 0.1)
        if (audio.volume > 0) return
        clearInterval(t)
        audio.pause()
        libera()
        if (dato !== indirizzo) URL.revokeObjectURL(indirizzo)
      }, 60)
    }
  }, [file, via, id])
  useEffect(() => { if (suona.current) suona.current.volume = generale }, [generale])
  // La soundtrack tace anche mentre si legge la soluzione: torna con la domanda dopo.
  const musicale = !!round?.file && estratti.has(round.file) && fase !== 'fine' ? round.id : null
  useEffect(() => (musicale ? silenzio('colonna') : undefined), [musicale])
  return { manca: !!file && !estratti.has(file) }
}
