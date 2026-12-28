import { useEffect, useRef, useSyncExternalStore } from 'react'
import { direttaViva, suCambio, suDiretta } from './collegamento'
import { supabase } from './supabase'

/** Con la diretta viva si rilegge solo ogni tanto, per sicurezza. */
const CALMA_MS = 30_000
/** Una lettura più lunga di così si dà per persa. */
const PERSA_MS = 8_000
const PIANO_MS = 20_000

type Opzioni = {
  /** Ogni quanto rileggere quando la diretta non c'è. */
  ogniMs?: number
  /** Rilegge a questo ritmo anche con la diretta viva: per ciò che cambia senza che i cambi arrivino qui. */
  fisso?: boolean
  /** Attesa dopo un cambio, per raccoglierne tanti insieme in una lettura sola. */
  raccogliMs?: number
}
export type Fonte<T> = { dati: () => T | null; ricarica: () => void; iscrivi: (f: () => void) => () => void }

/**
 * Un dato del database tenuto aggiornato: riletto a ogni cambio nelle tabelle indicate, e ogni tanto comunque.
 * Una fonte dichiarata fuori dai componenti si legge una volta sola per pagina, quanti che siano i componenti che la usano.
 * Se `leggi` restituisce null si tiene il dato di prima.
 */
export function creaFonte<T>(tabelle: string[], leggi: () => Promise<T | null>, { ogniMs = 4_000, fisso = false, raccogliMs = 40 }: Opzioni = {}): Fonte<T> {
  const chi = new Set<() => void>()
  let dati: T | null = null
  let turno = 0
  let inCorso = false
  let ancora = false
  let errori = 0
  let durata = 0
  let prossima: number | undefined
  let presto: number | undefined
  let smetti: (() => void) | null = null

  const programma = () => {
    clearTimeout(prossima)
    if (!smetti) return
    // Se il database arranca si rallenta, invece di dargli il colpo di grazia.
    const base = !fisso && direttaViva() ? CALMA_MS : Math.min(Math.max(PIANO_MS, ogniMs), Math.max(ogniMs, durata * 4) * 2 ** Math.min(errori, 4))
    prossima = window.setTimeout(carica, base * (0.85 + Math.random() * 0.3))
  }
  const carica = async () => {
    if (inCorso) { ancora = true; return }
    clearTimeout(presto)
    presto = undefined
    inCorso = true
    const mio = turno
    const inizio = performance.now()
    let scaduta: number | undefined
    const nuovi = await Promise.race([
      leggi().catch(() => null),
      new Promise<null>((ok) => { scaduta = window.setTimeout(() => ok(null), PERSA_MS) }),
    ])
    clearTimeout(scaduta)
    if (mio !== turno) return
    inCorso = false
    durata = performance.now() - inizio
    errori = nuovi === null ? errori + 1 : 0
    if (nuovi !== null) {
      dati = nuovi
      chi.forEach((f) => f())
    }
    if (ancora) { ancora = false; carica() } else programma()
  }
  /** I telefoni non rileggono tutti nello stesso istante. */
  const tra = (ms: number) => { presto ??= window.setTimeout(carica, ms * (1 + Math.random())) }

  const parti = () => {
    const via = [
      suCambio((c) => { if (tabelle.includes(c.table)) tra(raccogliMs) }),
      // Mentre la diretta era giù può essere cambiato qualcosa; quando cade si torna al ritmo svelto.
      suDiretta(() => tra(direttaViva() ? 200 : 1_000)),
    ]
    const torna = () => { if (document.visibilityState === 'visible') carica() }
    document.addEventListener('visibilitychange', torna)
    window.addEventListener('online', torna)
    smetti = () => {
      via.forEach((f) => f())
      document.removeEventListener('visibilitychange', torna)
      window.removeEventListener('online', torna)
    }
    carica()
  }
  const ferma = () => {
    smetti?.()
    smetti = null
    turno++
    clearTimeout(prossima)
    clearTimeout(presto)
    presto = undefined
    inCorso = ancora = false
    errori = durata = 0
    dati = null
  }
  return {
    dati: () => dati,
    ricarica: () => { if (smetti) carica() },
    iscrivi: (f) => {
      chi.add(f)
      if (chi.size === 1) parti()
      return () => {
        chi.delete(f)
        if (!chi.size) ferma()
      }
    },
  }
}

export function useFonte<T>(f: Fonte<T>): [T | null, () => void] {
  return [useSyncExternalStore(f.iscrivi, f.dati), f.ricarica]
}

/** Come una fonte, ma di un componente solo. Se `leggi` dipende da qualcosa che cambia, va messo in `chiave`: quando cambia si rilegge. */
export function useDiretta<T>(tabelle: string[], leggi: () => Promise<T | null>, ogniMs = 4_000, { chiave, ...altro }: Omit<Opzioni, 'ogniMs'> & { chiave?: string | number | boolean | null } = {}): [T | null, () => void] {
  const lettore = useRef(leggi)
  lettore.current = leggi
  const fonte = useRef<Fonte<T> | null>(null)
  fonte.current ??= creaFonte(tabelle, () => lettore.current(), { ogniMs, ...altro })
  const { ricarica } = fonte.current
  const prima = useRef(chiave)
  useEffect(() => { if (prima.current !== chiave) { prima.current = chiave; ricarica() } }, [chiave, ricarica])
  return useFonte(fonte.current)
}

/** Chiama una funzione del server. Restituisce null se è andata, altrimenti il messaggio da mostrare. */
export async function chiama(funzione: string, valori: Record<string, unknown> = {}): Promise<string | null> {
  const { error } = await supabase.rpc(funzione, valori).abortSignal(AbortSignal.timeout(6_000))
  if (!error) return null
  // P0001 = messaggio scritto da noi nel database, già in italiano.
  return error.code === 'P0001' ? error.message : 'Non è arrivato. Riprova.'
}
