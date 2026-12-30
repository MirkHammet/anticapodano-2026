import { useCallback, useState } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, creaFonte, useFonte } from '../../comune/diretta'
import { useAdesso } from '../../comune/orologio'

// Logica della Ruota del Bucio de culo lato client. Decide tutto il server: qui si legge, si aspetta che si fermi e si manda la leva.

export type Turno = { id: number; profilo_id: string; anno: number | null; libera: boolean; aperto: boolean; lasciato: boolean }
export type Giro = {
  id: number; turno_id: number; profilo_id: string; numero: number
  /** Id dello spicchio uscito. */
  spicchio: number
  esito: 'gadget' | 'punti' | 'lire' | 'penitenza' | 'niente'
  /** Punti o lire, col segno. */
  valore: number | null
  serie: number | null
  /** Quanto forte è stata tirata la leva, da 0 a 1. */
  forza: number
  lanciato_il: string; fermo_il: string
  /** La penitenza, se un giorno tornano sulla ruota. */
  testo: string | null
}
export type StatoRota = { libera: boolean; max_premi: number; senza_limite: boolean }
export type Spicchio = { id: number; tipo: 'gadget' | 'punti' | 'lire' | 'penitenza'; valore: number | null; serie: number | null }
export type Serie = { id: number; nome: string; colore: string }

const conSegno = (n: number) => `${n > 0 ? '+' : '-'}${Math.abs(n).toLocaleString('it-IT', { useGrouping: 'always' as never })}`
export const etichettaSpicchio = (s: Spicchio): string =>
  s.tipo === 'gadget' ? 'GACHA'
    : s.tipo === 'penitenza' ? 'PENITENZA'
      : s.tipo === 'lire' ? `${conSegno(s.valore!)}£` : `${conSegno(s.valore!)} ${Math.abs(s.valore!) === 1 ? 'PUNTO' : 'PUNTI'}`

/** I gadget si distribuiscono a distanza regolare tra gli altri, anche quando una serie finisce e gli spicchi calano. */
export function disponi(spicchi: Spicchio[]): Spicchio[] {
  const gadget = spicchi.filter((s) => s.tipo === 'gadget')
  const altri = spicchi.filter((s) => s.tipo !== 'gadget')
  if (!gadget.length) return altri
  const fetta = altri.length / gadget.length
  return gadget.flatMap((g, i) => [g, ...altri.slice(Math.round(i * fetta), Math.round((i + 1) * fetta))])
}

/**
 * vuota: nessuno di turno · tocca: si aspetta la leva di `turno` · gira: ruota in movimento, esito ancora segreto
 * esito: si legge com'è andata
 */
export type FaseRota = 'vuota' | 'tocca' | 'gira' | 'esito'

const ruota = creaFonte(['rota_stato', 'rota_spicchi'], async () => {
  const [s, p, z] = await Promise.all([
    supabase.from('rota_stato').select('*').eq('id', 1).maybeSingle(),
    supabase.from('rota_spicchi').select('id, tipo, valore, serie').eq('attivo', true).order('id'),
    supabase.from('gadget_serie').select('*').order('id'),
  ])
  if (!s.data || !p.data || !z.data) return null
  return { stato: s.data as StatoRota, spicchi: disponi(p.data as Spicchio[]), serie: z.data as Serie[] }
}, { ogniMs: 6_000 })
const giocata = creaFonte(['rota_turni', 'rota_giri'], async () => {
  const [t, g] = await Promise.all([
    supabase.from('rota_turni').select('*').order('id', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('rota_giri').select('*').eq('annullato', false).order('id', { ascending: false }).limit(1).maybeSingle(),
  ])
  return t.error || g.error ? null : { turno: t.data as Turno | null, giro: g.data as Giro | null }
}, { ogniMs: 3_000 })
const ricarica = () => { ruota.ricarica(); giocata.ricarica() }

export function useRota() {
  const [fissa] = useFonte(ruota)
  const [mossa] = useFonte(giocata)
  const dati = fissa && mossa ? { ...fissa, ...mossa } : null
  const ora = useAdesso(200)
  if (!dati) return null
  const { stato, turno, giro } = dati
  // Un turno nuovo manda via l'esito di quello prima.
  const vivo = giro && turno && giro.turno_id === turno.id ? giro : null
  const fase: FaseRota = !vivo ? (turno?.aperto ? 'tocca' : 'vuota') : ora < Date.parse(vivo.fermo_il) ? 'gira' : 'esito'
  const ferma = fase === 'esito' && ora > Date.parse(vivo!.fermo_il) + 1_000
  return {
    ...dati, giro: vivo, fase, ricarica,
    /** Vero quando chi è di turno può tirare la leva, oppure andarsene. */
    puoGirare: (turno?.aperto ?? false) && (fase === 'tocca' || ferma),
    /** In modalità libera la leva è di chi arriva prima. */
    puoLibera: stato.libera && !turno?.aperto && (fase === 'vuota' || ferma),
  }
}
export type Rota = NonNullable<ReturnType<typeof useRota>>

/** La leva: se la rete cade si rimanda con lo stesso numero, così il giro resta uno solo. */
export function useLeva(ricarica: () => void) {
  const [stato, setStato] = useState<{ invio: boolean; errore: string | null }>({ invio: false, errore: null })
  const tira = useCallback(async (forza: number) => {
    const richiesta = crypto.randomUUID()
    setStato({ invio: true, errore: null })
    for (let giro = 0; giro < 5; giro++) {
      const errore = await chiama('rota_gira', { richiesta, forza })
      if (errore !== 'Non è arrivato. Riprova.') {
        ricarica()
        return setStato({ invio: false, errore })
      }
      await new Promise((r) => setTimeout(r, 500 * (giro + 1)))
    }
    setStato({ invio: false, errore: 'La leva non è arrivata. Riprova.' })
  }, [ricarica])
  return { ...stato, tira }
}

/** Com'è andata, in due righe. Vale per TV, telefoni e regia. */
export function racconta(r: Rota, nome: (id: string | null) => string): { titolo: string; testo: string } {
  const g = r.giro!
  const chi = nome(g.profilo_id)
  const n = Math.abs(g.valore ?? 0)
  switch (g.esito) {
    case 'gadget': return { titolo: `${chi} vince!`, testo: `Un gacha ${r.serie.find((s) => s.id === g.serie)?.nome ?? ''}. Si apre dal telefono` }
    case 'punti': return { titolo: `${conSegno(g.valore!)} ${n === 1 ? 'punto' : 'punti'}`, testo: g.valore === 3 ? `Il colpo grosso di ${chi}` : g.valore === -3 ? `Il colpo basso a ${chi}` : `Per ${chi}` }
    case 'lire': return { titolo: `${conSegno(g.valore!)} lire`, testo: g.valore! > 0 ? `Per ${chi}, da spendere all'asta` : `Dalle tasche di ${chi}` }
    case 'penitenza': return { titolo: `Penitenza per ${chi}`, testo: g.testo ?? '' }
    case 'niente': return { titolo: 'Niente', testo: `Era un gacha, ma ${chi} ne ha già ${r.stato.max_premi} dalla Ruota: è il massimo` }
  }
}

/** L'esito sul tabellone, in poche caselle. */
export const esitoCorto = (g: Giro): string => g.esito === 'gadget' ? 'GACHA' : g.esito === 'niente' ? 'NIENTE' : g.esito === 'penitenza' ? 'PENITENZA'
  : g.esito === 'lire' ? `${conSegno(g.valore!)}£` : `${conSegno(g.valore!)} ${Math.abs(g.valore!) === 1 ? 'PUNTO' : 'PUNTI'}`
