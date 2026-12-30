import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// Tutti gli schermi contano sull'ora del server: i telefoni possono avere l'orologio sbagliato.
let scarto = 0
let precisione = Infinity
/** Modalità test: quanto l'ora simulata dista da quella vera (`serata.ora_scarto_ms`). Lo tiene aggiornato ProviderSerata. */
let simulato = 0
export const simulaOra = (ms: number) => { simulato = ms }

/** L'ora della festa: quella del server, o quella simulata in modalità test. Come `private.adesso()` nel database. */
export function adesso(): number {
  return Date.now() + scarto + simulato
}
/** L'ora del server anche quando la festa ne segue una simulata: serve solo a mostrarla in regia. */
export const oraVera = () => Date.now() + scarto

export async function sincronizzaOrologio(): Promise<void> {
  // Più misure, si tiene quella con l'andata e ritorno più breve.
  for (let i = 0; i < 4; i++) {
    const inizio = performance.now()
    const partenza = Date.now()
    const { data, error } = await supabase.rpc('ora')
    const viaggio = performance.now() - inizio
    if (!error && data && viaggio < precisione) {
      precisione = viaggio
      scarto = new Date(data as string).getTime() - (partenza + viaggio / 2)
    }
  }
}

// L'orologio del telefono può cambiare o fermarsi in standby: ogni tanto si rimisura da capo.
export function rimisuraOrologio(): Promise<void> {
  precisione = Infinity
  return sincronizzaOrologio()
}

/** Ora corrente, aggiornata ogni `passo` millisecondi. */
export function useAdesso(passo = 250): number {
  const [ora, setOra] = useState(adesso)
  useEffect(() => {
    const t = window.setInterval(() => setOra(adesso()), passo)
    return () => clearInterval(t)
  }, [passo])
  return ora
}

export type Mancano = { totale_s: number; giorni: number; ore: number; minuti: number; secondi: number }

export function mancano(mezzanotte: string, ora: number): Mancano {
  const totale_s = Math.max(0, Math.ceil((new Date(mezzanotte).getTime() - ora) / 1000))
  return {
    totale_s,
    giorni: Math.floor(totale_s / 86400),
    ore: Math.floor((totale_s % 86400) / 3600),
    minuti: Math.floor((totale_s % 3600) / 60),
    secondi: totale_s % 60,
  }
}

const due = (n: number) => String(n).padStart(2, '0')
export const cifre = (m: Mancano) => `${due(m.ore)}:${due(m.minuti)}:${due(m.secondi)}`

export function oraItaliana(ora: number, conSecondi = false): string {
  return new Date(ora).toLocaleTimeString('it-IT', {
    timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', ...(conSecondi ? { second: '2-digit' } : {}),
  })
}

export function dataItaliana(ora: number): string {
  const s = new Date(ora).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', weekday: 'short', day: 'numeric', month: 'short' })
  return s.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())
}

export function testoPromemoria(minuti: number): string {
  if (minuti === 60) return "MANCA UN'ORA ALLA MEZZANOTTE"
  if (minuti % 60 === 0) return `MANCANO ${minuti / 60} ORE ALLA MEZZANOTTE`
  if (minuti === 90) return "MANCA UN'ORA E MEZZA ALLA MEZZANOTTE"
  return minuti === 1 ? 'MANCA UN MINUTO ALLA MEZZANOTTE' : `MANCANO ${minuti} MINUTI ALLA MEZZANOTTE`
}
