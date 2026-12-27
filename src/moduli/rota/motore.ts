import { useCallback, useState } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, useDiretta } from '../../comune/diretta'
import { useAdesso } from '../../comune/orologio'

// Logica della Sacra Rota lato client. Decide tutto il server: qui si legge, si aspetta che la ruota si fermi e si manda la leva.

export type Esito = 'gadget' | 'penitenza' | 'piu' | 'meno' | 'scarica' | 'ruba' | 'lire' | 'niente'
export type Turno = { id: number; profilo_id: string; anno: number | null; libera: boolean; aperto: boolean }
export type Giro = {
  id: number; turno_id: number; profilo_id: string; numero: number
  /** Da 1 a 12, in senso orario dall'alto. */
  spicchio: number
  esito: Esito
  /** Quanto forte è stata tirata la leva, da 0 a 1. */
  forza: number
  lanciato_il: string; fermo_il: string
  /** La penitenza, se c'è. */
  testo: string | null
  gadget_id: number | null
  /** Chi fa la penitenza o viene derubato; vuoto finché chi ha girato non sceglie. */
  tocca_a: string | null
}
export type StatoRota = { libera: boolean; probabilita: number[]; punti: number; ruba: number; lire: number }
export type Gadget = { id: number; nome: string; etichetta: string; destinazione: 'rota' | 'asta' | 'podio'; vinto_da: string | null; vinto_con: string | null }

/** Stesso ordine di private.rota_spicchi() nel database. */
export const SPICCHI: Esito[] = ['gadget', 'penitenza', 'piu', 'gadget', 'penitenza', 'ruba', 'gadget', 'scarica', 'lire', 'gadget', 'penitenza', 'meno']

export const etichettaSpicchio = (e: Esito, s: StatoRota, libera: boolean): string => ({
  gadget: libera ? 'NIENTE' : 'GADGET', penitenza: 'PENITENZA', piu: `+${s.punti}`, meno: `-${s.punti}`,
  scarica: 'SCARICABARILE', ruba: `RUBA ${s.ruba}`, lire: `${s.lire / 1000}.000 LIRE`, niente: 'NIENTE',
})[e]

/**
 * vuota: nessuno di turno · tocca: si aspetta la leva di `turno` · gira: ruota in movimento, esito ancora segreto
 * scelta: chi ha girato deve scegliere la vittima · esito: si legge com'è andata
 */
export type FaseRota = 'vuota' | 'tocca' | 'gira' | 'scelta' | 'esito'

export function useRota() {
  const [dati, ricarica] = useDiretta(['rota_stato', 'rota_turni', 'rota_giri', 'gadget'], async () => {
    const [s, t, g, p] = await Promise.all([
      supabase.from('rota_stato').select('*').eq('id', 1).maybeSingle(),
      supabase.from('rota_turni').select('*').order('id', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('rota_giri').select('*').eq('annullato', false).order('id', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('gadget').select('*').order('id'),
    ])
    if (!s.data || t.error || g.error || !p.data) return null
    return { stato: s.data as StatoRota, turno: t.data as Turno | null, giro: g.data as Giro | null, gadget: p.data as Gadget[] }
  }, 3_000)
  const ora = useAdesso(200)
  if (!dati) return null
  const { stato, turno, giro, gadget } = dati
  // Un turno nuovo manda via l'esito di quello prima.
  const vivo = giro && turno && giro.turno_id === turno.id ? giro : null
  const fase: FaseRota = !vivo ? (turno?.aperto ? 'tocca' : 'vuota')
    : ora < Date.parse(vivo.fermo_il) ? 'gira'
      : !vivo.tocca_a && (vivo.esito === 'ruba' || vivo.esito === 'scarica') ? 'scelta' : 'esito'
  return {
    stato, turno, giro: vivo, gadget, fase, ricarica,
    premio: gadget.find((g) => g.id === vivo?.gadget_id) ?? null,
    /** Vero quando chi è di turno può tirare la leva. */
    puoGirare: (turno?.aperto ?? false) && (fase === 'tocca' || (fase === 'esito' && ora > Date.parse(vivo!.fermo_il) + 1_000)),
    /** In modalità libera la leva è di chi arriva prima. */
    puoLibera: stato.libera && !turno?.aperto && (fase === 'vuota' || (fase === 'esito' && ora > Date.parse(vivo!.fermo_il) + 1_000)),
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
  switch (g.esito) {
    case 'gadget': return { titolo: `${chi} vince!`, testo: r.premio?.nome ?? 'Un gadget' }
    case 'penitenza': return { titolo: `Penitenza per ${chi}`, testo: g.testo ?? '' }
    case 'scarica': return { titolo: g.tocca_a ? `Penitenza per ${nome(g.tocca_a)}` : `Scaricabarile: ${chi} sceglie chi la fa`, testo: g.testo ?? '' }
    case 'ruba': return { titolo: g.tocca_a ? `${chi} ruba ${r.stato.ruba} punti a ${nome(g.tocca_a)}` : `${chi} può rubare ${r.stato.ruba} punti`, testo: g.tocca_a ? '' : 'Sta scegliendo la vittima' }
    case 'piu': return { titolo: `+${r.stato.punti} punti`, testo: `Per ${chi}` }
    case 'meno': return { titolo: `-${r.stato.punti} punti`, testo: `Per ${chi}` }
    case 'lire': return { titolo: `${r.stato.lire / 1000}.000 lire`, testo: `Per ${chi}, da spendere all'asta` }
    case 'niente': return { titolo: 'Niente', testo: `${chi} torna a sedersi` }
  }
}
