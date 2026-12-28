import { useSyncExternalStore } from 'react'
import { supabase } from '../../comune/supabase'

// Ciò che il gioco dice alla pagina della TV. Il contratto coi messaggi è nel repository del gioco (party hub v1).

export type Detto = { stanza: string | null; schermo: string | null; occupata: boolean; suono: boolean }
type Ponte = Detto & { /** Il gioco risponde. */ vivo: boolean }
const MUTO: Ponte = { vivo: false, stanza: null, schermo: null, occupata: false, suono: true }

let stato = MUTO
const chi = new Set<() => void>()
export const ponte = () => stato
export function cambiaPonte(nuovo: Partial<Ponte> | null) {
  const poi = nuovo ? { ...stato, ...nuovo } : MUTO
  if ((Object.keys(poi) as (keyof Ponte)[]).every((k) => poi[k] === stato[k])) return
  stato = poi
  chi.forEach((f) => f())
}
export const usePonte = () => useSyncExternalStore((f) => { chi.add(f); return () => { chi.delete(f) } }, ponte)

// ---------- Risultati: si segnano sul Mac prima di dire "ricevuto" al gioco, così non si perdono se cade la rete o si ricarica la pagina.

const CODA = 'anticapodano-2026-fotten-risultati'
const RIPROVA_MS = 4_000
const BUTTA_MS = 12 * 3_600_000
type Voce = { dati: { partita: string } & Record<string, unknown>; quando: number }
const leggi = (): Voce[] => { try { return JSON.parse(localStorage.getItem(CODA) ?? '[]') } catch { return [] } }
const scrivi = (v: Voce[]) => localStorage.setItem(CODA, JSON.stringify(v))
let inCorso = false

export function segnaRisultato(dati: Voce['dati']) {
  const coda = leggi()
  if (!coda.some((v) => v.dati.partita === dati.partita)) scrivi([...coda, { dati, quando: Date.now() }])
  mandaRisultati()
}

export async function mandaRisultati() {
  if (inCorso) return
  inCorso = true
  for (const { dati, quando } of leggi()) {
    const { error } = await supabase.rpc('fotten_risultato', { dati }).abortSignal(AbortSignal.timeout(6_000))
    // 22 e 23 sono dati che il database non accetterà mai: riprovare non serve, il risultato lo scrive la regia.
    if (!error || /^2[23]/.test(error.code) || Date.now() - quando > BUTTA_MS) scrivi(leggi().filter((v) => v.dati.partita !== dati.partita))
  }
  inCorso = false
  if (leggi().length) window.setTimeout(mandaRisultati, RIPROVA_MS)
}
