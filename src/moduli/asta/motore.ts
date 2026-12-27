import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../comune/supabase'
import { useDiretta } from '../../comune/diretta'
import { useAdesso } from '../../comune/orologio'
import type { Gadget } from '../gadget/motore'

// Logica dell'asta lato client. Il tempo riguarda solo il prossimo rilancio: ogni offerta lo fa ripartire.

export type Offerta = { p: string; lire: number; il: string }
export type Lotto = {
  id: number; gadget_id: number; oro: boolean; stato: 'aperto' | 'sospeso' | 'venduto' | 'invenduto' | 'annullato'
  offerta: number | null; migliore: string | null
  /** Tutte le puntate, dalla prima all'ultima. */
  offerte: Offerta[]
  scade_il: string
}
export type StatoAsta = { prima_s: number; rilancio_s: number; base: number; passo: number; preset: number[]; un_lotto_a_testa: boolean }
export type Portafoglio = { profilo_id: string; nome: string; lire: number; ha_vinto: boolean }

const TOLLERANZA_MS = 800
const nomePezzo = (gadget: Gadget[], l: Lotto) => `${gadget.find((g) => g.id === l.gadget_id)?.nome ?? 'Un gadget'}${l.oro ? ', versione ORO' : ''}`

/** @param ritardoSpinta ms dopo la scadenza in cui questo schermo chiede al server di chiudere: 0 la TV, di più i telefoni, null mai. */
export function useAsta(ritardoSpinta: number | null) {
  const [dati, ricarica] = useDiretta(['asta_stato', 'asta_lotti', 'gadget', 'lire', 'punti'], async () => {
    const [s, l, g, p] = await Promise.all([
      supabase.from('asta_stato').select('*').eq('id', 1).maybeSingle(),
      supabase.from('asta_lotti').select('*').neq('stato', 'annullato').order('id', { ascending: false }),
      supabase.from('gadget').select('*').order('id'),
      supabase.from('portafogli').select('*').order('lire', { ascending: false }).order('nome'),
    ])
    if (!s.data || !l.data || !g.data || !p.data) return null
    return { stato: s.data as StatoAsta, lotti: l.data as Lotto[], gadget: g.data as Gadget[], portafogli: p.data as Portafoglio[] }
  }, 2_500)
  const ora = useAdesso(100)
  const ultimaSpinta = useRef(0)
  const lotto = dati?.lotti[0] ?? null
  const scade = lotto?.stato === 'aperto' ? Date.parse(lotto.scade_il) : Infinity
  useEffect(() => {
    if (ritardoSpinta === null || ora < scade + TOLLERANZA_MS + ritardoSpinta || Date.now() - ultimaSpinta.current < 1_000) return
    ultimaSpinta.current = Date.now()
    supabase.rpc('asta_avanza').then(ricarica, () => undefined)
  }, [ora, scade, ritardoSpinta, ricarica])
  if (!dati) return null
  const resta = lotto?.stato === 'aperto' ? Math.max(0, scade - ora) / 1000 : 0
  return {
    ...dati, lotto, ricarica,
    premio: lotto && nomePezzo(dati.gadget, lotto),
    /** Secondi interi per rilanciare. */
    secondi: Math.ceil(resta),
    /** "E uno" a 4 secondi, "e due" a 2, "aggiudicato" a 0. Solo se qualcuno ha offerto. */
    avviso: !lotto?.migliore ? null : lotto.stato === 'venduto' || (lotto.stato === 'aperto' && resta === 0) ? 'aggiudicato' as const
      : lotto.stato !== 'aperto' || resta > 4 ? null : resta > 2 ? 'uno' as const : 'due' as const,
    minimo: lotto?.offerta ? lotto.offerta + dati.stato.passo : dati.stato.base,
    /** Le tre offerte pronte, già sommate a quella in testa. */
    pronte: dati.stato.preset.map((x) => (lotto?.offerta ?? dati.stato.base - dati.stato.preset[0]) + x),
  }
}
export const AVVISI = { uno: 'E UNO...', due: 'E DUE...', aggiudicato: 'AGGIUDICATO!' }

/** L'offerta si rimanda da sola finché il server risponde: la stessa cifra due volte vale una volta. */
export function useOfferta(ricarica: () => void) {
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const offri = async (lotto: number, lire: number) => {
    setInvio(true)
    setErrore(null)
    for (let giro = 0; giro < 4; giro++) {
      const { data, error } = await supabase.rpc('asta_offri', { lotto, lire }).abortSignal(AbortSignal.timeout(2_500))
      if (!error) {
        setErrore(data.no ? `${data.no}${data.minimo ? ` ${data.minimo / 1000}.000 lire` : ''}` : null)
        setInvio(false)
        return ricarica()
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    setErrore('Offerta non arrivata, la rete ha fatto cilecca')
    setInvio(false)
  }
  return { invio, errore, offri }
}
