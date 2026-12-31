import { supabase } from './supabase'

// Un solo canale Realtime per pagina: riceve i cambi di tutte le tabelle e li smista a chi interessano.
// Sa anche se la diretta è viva, così le letture periodiche si diradano: ogni lettura occupa il database, e
// il 28/12 le troppe letture di sei schermi lo bloccavano per decine di secondi.

export type Cambio = { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; table: string; new: Record<string, unknown>; old: Record<string, unknown>; /** Quando il database l'ha scritto, sull'ora vera del server. */ commit_timestamp?: string }
const RIFAI_MS = 30_000

const ascolta = new Set<(c: Cambio) => void>()
const avvisa = new Set<() => void>()
let iscritta = false
let battito = true
let canale: ReturnType<typeof supabase.channel> | null = null

/** Vero se i cambi arrivano da soli: canale aperto e server che risponde al battito. */
export const direttaViva = () => iscritta && battito

function segna(nuova: { iscritta?: boolean; battito?: boolean }) {
  const prima = direttaViva()
  iscritta = nuova.iscritta ?? iscritta
  battito = nuova.battito ?? battito
  if (direttaViva() !== prima) avvisa.forEach((f) => f())
}

function apri() {
  const mio = supabase.channel('cambi')
  canale = mio
  mio.on('postgres_changes', { event: '*', schema: 'public' }, (p) => {
    const c = p as unknown as Cambio
    ascolta.forEach((f) => f(c))
  }).subscribe((stato) => { if (canale === mio) segna({ iscritta: stato === 'SUBSCRIBED' }) })
}

function avvia() {
  if (canale) return
  supabase.realtime.onHeartbeat((stato) => {
    if (stato === 'ok') segna({ battito: true })
    else if (stato !== 'sent') segna({ battito: false })
  })
  apri()
  // Se il canale non torna da solo se ne apre uno nuovo.
  let giu = 0
  window.setInterval(() => {
    giu = iscritta ? 0 : giu + 1
    if (giu < 2 || !canale) return
    giu = 0
    supabase.removeChannel(canale).then(apri, apri)
  }, RIFAI_MS)
}

/** Butta il canale e ne apre uno nuovo: per una diretta che sembra viva ma non porta più niente. */
export function riapriDiretta() {
  if (!canale) return
  segna({ iscritta: false })
  supabase.removeChannel(canale).then(apri, apri)
}

/** Riceve ogni cambio del database, con la riga nuova. Restituisce come smettere. */
export function suCambio(f: (c: Cambio) => void): () => void {
  avvia()
  ascolta.add(f)
  return () => { ascolta.delete(f) }
}

/** Avvisa quando la diretta cade o torna. */
export function suDiretta(f: () => void): () => void {
  avvia()
  avvisa.add(f)
  return () => { avvisa.delete(f) }
}
