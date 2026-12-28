import { useEffect, useSyncExternalStore } from 'react'
import { comandaSquizz, type Fase, type Round } from './motore'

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

/** Suona l'estratto mentre si risponde e lo spegne con una breve sfumata. */
export function useEstratto(round: Round | null, fase: Fase) {
  const file = (round && fase === 'rispondi' && round.file) || null
  useEffect(() => {
    const dato = file ? estratti.get(file) : undefined
    if (!dato) return
    const indirizzo = typeof dato === 'string' ? dato : URL.createObjectURL(dato)
    const audio = new Audio(indirizzo)
    audio.play().catch(() => undefined)
    return () => {
      const t = window.setInterval(() => {
        audio.volume = Math.max(0, audio.volume - 0.1)
        if (audio.volume > 0) return
        clearInterval(t)
        audio.pause()
        if (dato !== indirizzo) URL.revokeObjectURL(indirizzo)
      }, 60)
    }
  }, [file])
  return { manca: !!file && !estratti.has(file) }
}
