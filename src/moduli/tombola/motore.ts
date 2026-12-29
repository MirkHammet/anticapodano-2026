import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, creaFonte, useFonte } from '../../comune/diretta'
import { mancano, useAdesso } from '../../comune/orologio'
import { useSerata } from '../../comune/serata'
import { useSessione } from '../../comune/sessione'
import { migliaia } from '../squizz/motore'

// Logica della tombola segreta lato client. Il segreto lo tiene il server: di una casella coperta e non ancora chiamata
// qui arriva solo che c'è, e nessuno riceve la cartella di un altro.

export type StatoTombola = {
  /** Uno per premio, dall'ambo alla tombola. */
  attivi: boolean[]; punti: number[]; lire: number[]
  gacha: boolean; coperte: 'provocabili' | 'tutte' | 'nessuna'; eventi: number; tavolino: boolean
}
export type Chiamata = { id: number; evento: number; testo: string; da: string | null; quante: number; il: string }
/** `livello` da 1 (ambo) a 5 (tombola). Senza `chiamata` è la tombola data a chi ha più caselle. */
export type Premio = { id: number; livello: number; chi: string; chiamata: number | null; gacha: boolean; il: string }
export type Segnalazione = { id: number; evento: number; testo: string; chi: string; stato: 'attesa' | 'rifiutata'; il: string }
export type Casella = { coperta: boolean; testo?: string; chiamata?: number | null }
export type Tombola = {
  stato: StatoTombola
  /** Null finché la regia non consegna le cartelle. */
  partita: { consegnata_il: string; chiusa_il: string | null; riaperta: boolean; eventi: number } | null
  chiamate: Chiamata[]
  premi: Premio[]
  /** Le proprie; alla regia tutte quelle in attesa. */
  segnalazioni: Segnalazione[]
  /** Chi ha la cartella, quante caselle ha segnate e quante nella fila migliore. */
  segni: { chi: string; segnate: number; fila: number }[]
  /** Solo la propria: tre file da cinque, una dopo l'altra. */
  cartella: { il: string; caselle: Casella[] } | null
  materiale: { eventi: number; provocabili: number } | null
}
export type Evento = { id: number; testo: string }

const TABELLE = ['tombola_stato', 'tombola_partita', 'tombola_chiamate', 'tombola_segnalazioni', 'tombola_premi']
const tombola = creaFonte(TABELLE, async () => (await supabase.rpc('tombola_vedi')).data as Tombola | null, { ogniMs: 7_000, raccogliMs: 150 })
/** Tutti gli eventi in gioco, uguale per tutti: si legge solo quando qualcuno apre l'elenco. */
const eventi = creaFonte(['tombola_partita'], async () => (await supabase.rpc('tombola_elenco')).data as Evento[] | null, { ogniMs: 20_000 })
/** Chi è collegato adesso, per la consegna: come sul server, telefoni visti negli ultimi 90 secondi. */
const presenze = creaFonte([], async () => (await supabase.from('presenze').select('profilo_id, visto_il')).data as { profilo_id: string; visto_il: string }[] | null, { ogniMs: 8_000, fisso: true })

export const useTombola = () => useFonte(tombola)
export const useElenco = () => useFonte(eventi)[0]
export function usePresenti(): string[] {
  const ora = useAdesso(2_000)
  return (useFonte(presenze)[0] ?? []).filter((p) => ora - Date.parse(p.visto_il) < 90_000).map((p) => p.profilo_id)
}

const PREMI = ['Ambo', 'Terno', 'Quaterna', 'Cinquina', 'Tombola']
export const LIVELLI = [1, 2, 3, 4, 5]
export const nomePremio = (l: number) => PREMI[l - 1]
/** "il terno", "la quaterna". */
export const ilPremio = (l: number) => ['l\'ambo', 'il terno', 'la quaterna', 'la cinquina', 'la tombola'][l - 1]
export const alPremio = (l: number) => ['all\'ambo', 'al terno', 'alla quaterna', 'alla cinquina', 'alla tombola'][l - 1]
export const conta = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`
export const tiManca = (n: number) => (n === 1 ? 'ti manca 1' : `ti mancano ${n}`)
/** "Anna, Bruno e Carla" */
export const insieme = (nomi: string[]) => (nomi.length > 1 ? `${nomi.slice(0, -1).join(', ')} e ${nomi.at(-1)}` : nomi[0] ?? '')

/** Il premio che si gioca adesso: il più basso non ancora vinto. Null se sono finiti o la tombola è chiusa. */
export const inPalio = (t: Tombola): number | null =>
  t.partita?.chiusa_il ? null : LIVELLI.find((l) => t.stato.attivi[l - 1] && !t.premi.some((p) => p.livello === l)) ?? null
/** Quante caselle mancano a un premio, da quante ne ha segnate in una fila e in tutto. */
export const mancaA = (livello: number, fila: number, segnate: number) => Math.max(1, livello === 5 ? 15 - segnate : livello + 1 - fila)
/** "+2 punti e 10.000 lire" */
export function vale(s: StatoTombola, livello: number, gacha = false): string {
  const [punti, lire] = [s.punti[livello - 1], s.lire[livello - 1]]
  return insieme([punti ? `+${conta(punti, 'punto', 'punti')}` : '', lire ? `${migliaia(lire)} lire` : '', gacha ? 'un gacha' : ''].filter(Boolean)) || 'Solo la gloria'
}

/** Le segnalazioni in attesa, una riga per evento anche se l'hanno mandato in tanti. */
export function daConfermare(t: Tombola | null) {
  const righe = new Map<number, { evento: number; testo: string; il: string; chi: string[] }>()
  for (const s of t?.segnalazioni ?? []) {
    if (s.stato !== 'attesa') continue
    const r = righe.get(s.evento)
    if (r) r.chi.push(s.chi)
    else righe.set(s.evento, { evento: s.evento, testo: s.testo, il: s.il, chi: [s.chi] })
  }
  return [...righe.values()]
}

/** Comandi di regia e azioni del telefono, col messaggio d'errore da mostrare. */
export function useComandoTombola(funzione: 'tombola_regia' | 'tombola_azione') {
  const [errore, setErrore] = useState<string | null>(null)
  const [invio, setInvio] = useState(false)
  const fai = async (azione: string, valori: Record<string, unknown> = {}) => {
    setInvio(true)
    const e = await chiama(funzione, { azione, valori })
    setErrore(e)
    setInvio(false)
    tombola.ricarica()
    return !e
  }
  return { fai, errore, invio }
}

/** Chiede al server di andare avanti finché serve, un tentativo ogni 5 secondi. */
function useSpinta(serve: boolean, ora: number) {
  const ultima = useRef(0)
  useEffect(() => {
    if (!serve || ora - ultima.current < 5_000) return
    ultima.current = ora
    chiama('tombola_azione', { azione: 'avanza' }).then(tombola.ricarica)
  }, [serve, ora])
}

/**
 * Se la tombola non esce, poco prima della mezzanotte si dà a chi ha più caselle: vero quando è ora di dirlo al server.
 * Lo fa la TV; se tace, mezzo minuto dopo i telefoni.
 */
function daChiudere(t: Tombola | null, mezzanotte: string | undefined, ora: number, ritardo_s: number) {
  if (!t?.partita || t.partita.chiusa_il || t.partita.riaperta || !mezzanotte) return false
  const s = mancano(mezzanotte, ora).totale_s
  return s < 12 * 60 - ritardo_s && s > 2 * 60 && t.stato.tavolino && t.stato.attivi[4] && t.chiamate.length > 0 && !t.premi.some((p) => p.livello === 5)
}
export function useChiusura(t: Tombola | null) {
  const { serata } = useSerata()
  const ora = useAdesso(1_000)
  useSpinta(daChiudere(t, serata?.mezzanotte, ora, 0), ora)
}

// ---------- cosa ha già visto chi tiene in mano il telefono

type Viste = { chi: string; chiamata: number; premi: number[] }
const CASSETTO = 'tombola-viste'
const NESSUNA: Viste = { chi: '', chiamata: 0, premi: [] }
let viste: Viste = (() => { try { return { ...NESSUNA, ...JSON.parse(localStorage.getItem(CASSETTO) ?? '{}') } } catch { return NESSUNA } })()
const ascolta = new Set<() => void>()
function segna(nuove: Viste) {
  viste = nuove
  try { localStorage.setItem(CASSETTO, JSON.stringify(nuove)) } catch { /* si rivedranno dopo una ricarica */ }
  ascolta.forEach((f) => f())
}
const useViste = () => useSyncExternalStore((f) => { ascolta.add(f); return () => { ascolta.delete(f) } }, () => viste)

/** Una volta sola per telefono: chi arriva a consegna fatta chiede la sua cartella. */
export function useCartellaMia() {
  const [t] = useTombola()
  const { serata } = useSerata()
  const ora = useAdesso(1_000)
  useSpinta(!!t?.partita && !t.partita.chiusa_il && !t.cartella || daChiudere(t, serata?.mezzanotte, ora, 30), ora)
}

/** La propria tombola. Tiene anche il conto di ciò che è successo mentre si guardava altro. */
export function useMiaTombola() {
  const [t] = useTombola()
  const { profilo } = useSessione()
  const tutte = useViste()
  const io = profilo?.id
  if (!t || !io) return null
  const mie = tutte.chi === io ? tutte : { ...NESSUNA, chi: io }
  const caselle = t.cartella?.caselle ?? []
  const segnate = caselle.map((c, i) => ({ ...c, posto: i, chi: t.chiamate.find((x) => x.id === c.chiamata) })).filter((c) => c.chi)
  // Quelle uscite prima di ricevere la cartella c'erano già: non sono novità.
  const nuove = segnate.filter((c) => c.chi!.id > mie.chiamata && Date.parse(c.chi!.il) > Date.parse(t.cartella!.il)).sort((a, b) => a.chi!.id - b.chi!.id)
  const vinti = t.premi.filter((p) => p.chi === io && !mie.premi.includes(p.id))
  const fila = (f: number) => segnate.filter((c) => Math.floor(c.posto / 5) === f).length
  const palio = inPalio(t)
  return {
    ...t, io,
    /** Solo le proprie: a chi tiene la regia il server le manda tutte. */
    segnalazioni: t.segnalazioni.filter((s) => s.chi === io),
    segnate, nuove, vinti, fila, palio,
    manca: palio && mancaA(palio, Math.max(fila(0), fila(1), fila(2)), segnate.length),
    /** Fin dove aveva già guardato. */
    vista: mie.chiamata,
    guardate: () => segna({ ...mie, chiamata: Math.max(mie.chiamata, ...nuove.map((c) => c.chi!.id)) }),
    festeggiati: (id: number) => segna({ ...mie, premi: [...mie.premi, id].slice(-20) }),
  }
}
export type MiaTombola = NonNullable<ReturnType<typeof useMiaTombola>>
