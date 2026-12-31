import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, creaFonte, useFonte } from '../../comune/diretta'
import { portafogli } from '../../comune/portafogli'
import { useSessione } from '../../comune/sessione'
import { useAdesso } from '../../comune/orologio'

// Logica delle missioni lato client. Il database manda a ognuno solo ciò che può leggere: la propria missione,
// quella di cui è testimone e quelle già svelate. Anche la regia, che gioca, non riceve i testi degli altri.

export type Missione = {
  id: number; profilo_id: string; difficolta: number; titolo: string; testo: string; riuscita: string
  stato: 'in_corso' | 'da_confermare' | 'riuscita' | 'bruciata' | 'cambiata' | 'fallita'
  /** Falso se una contestazione è stata accolta: riuscita, ma non dà punti. */
  valida: boolean
  /** Cambiata da chi la aveva, non dalla regia. */
  cambio: boolean
  testimone_id: string | null; creata_il: string; svelata_il: string | null
}
export type Accusa = { id: number; missione_id: number; da: string; a: string; frase: string; stato: 'in_attesa' | 'giusta' | 'sbagliata' }
export type Contestazione = {
  id: number; missione_id: number; accusa_id: number | null; da: string; frase: string
  stato: 'aperta' | 'al_voto' | 'accolta' | 'respinta'; voti: Record<string, boolean>; voto_scade_il: string | null
}
export type StatoMissioni = {
  attive: boolean; pausa: boolean; a_testa: number; cambi: number
  punti_riuscita: number; punti_sgamata: number; penali: number[]; contesta_min: number
  /** Tentativi a testa in tutta la sera, giusti o sbagliati. */
  sgamate: number
  /** Prezzo del primo cambio a pagamento e della prima missione extra: poi raddoppiano. */
  cambio_lire: number; missione_lire: number
}
/** Una missione vista senza sapere cosa chiede. */
export type Segreta = { id: number; profilo_id: string; stato: string; creata_il: string; testimone_id: string | null; accuse_in_attesa: { id: number; da: string }[] }
export type Spesa = { id: number; profilo_id: string; lire: number; motivo: string; riferimento: string }
const base = creaFonte(['missioni_stato', 'missioni', 'missioni_accuse', 'missioni_contestazioni'], async () => {
  const [s, m, a, c] = await Promise.all([
    supabase.from('missioni_stato').select('*').eq('id', 1).maybeSingle(),
    supabase.from('missioni').select('*').order('id'),
    supabase.from('missioni_accuse').select('*').order('id'),
    supabase.from('missioni_contestazioni').select('*').order('id'),
  ])
  if (!s.data || !m.data || !a.data || !c.data) return null
  return { stato: s.data as StatoMissioni, missioni: m.data as Missione[], accuse: a.data as Accusa[], contestazioni: c.data as Contestazione[] }
}, { ogniMs: 7_000 })
const speseFatte = creaFonte(['lire'], async () =>
  (await supabase.from('lire').select('id, profilo_id, lire, motivo, riferimento').or('riferimento.like.missione:*,riferimento.like.cambio:*').order('id')).data as Spesa[] | null, { ogniMs: 12_000, raccogliMs: 600 })
/** L'offerta in testa all'asta, se ce n'è una aperta. */
const inTesta = creaFonte(['asta_lotti'], async () => {
  const { data, error } = await supabase.from('asta_lotti').select('migliore, offerta').in('stato', ['aperto', 'sospeso']).maybeSingle()
  return error ? null : (data ?? { migliore: null, offerta: 0 }) as { migliore: string | null; offerta: number }
}, { ogniMs: 10_000, raccogliMs: 500 })
const ricarica = () => { base.ricarica(); speseFatte.ricarica(); portafogli.ricarica() }

/**
 * Chi e a che punto, senza testi, anche per le missioni segrete degli altri. A ritmo fisso:
 * di quelle il database non avvisa nessuno, nemmeno la regia.
 */
export const elenco = creaFonte(['missioni', 'missioni_accuse'], async () => (await supabase.rpc('missioni_elenco')).data as Segreta[] | null, { ogniMs: 10_000, fisso: true })

export function useMissioni() {
  const [dati] = useFonte(base)
  const [spese] = useFonte(speseFatte)
  const [tasche] = useFonte(portafogli)
  const [testa] = useFonte(inTesta)
  if (!dati || !spese || !tasche || !testa) return null
  return { ...dati, spese, ricarica,
    /** Lire che ognuno può spendere: quelle nell'offerta in testa all'asta sono impegnate. */
    lire: Object.fromEntries(tasche.map((x) => [x.profilo_id, x.lire - (testa.migliore === x.profilo_id ? testa.offerta : 0)])) as Record<string, number> }
}
export type Missioni = NonNullable<ReturnType<typeof useMissioni>>

/** Tutto ciò che riguarda chi tiene in mano il telefono. */
export function useMieMissioni() {
  const tutto = useMissioni()
  const { profilo } = useSessione()
  const ora = useAdesso(1000)
  const io = profilo?.id
  const mia = tutto?.missioni.find((m) => m.profilo_id === io && (m.stato === 'in_corso' || m.stato === 'da_confermare')) ?? null
  const ferme = !tutto || !tutto.stato.attive || tutto.stato.pausa

  // Chi arriva a serata iniziata chiede la sua missione; i voti scaduti li chiude il primo telefono che se ne accorge.
  const chiuse = tutto?.missioni.filter((m) => m.profilo_id === io && ['riuscita', 'bruciata', 'fallita'].includes(m.stato)).length ?? 0
  const manca = !ferme && !mia && chiuse < tutto.stato.a_testa
  const votoScaduto = tutto?.contestazioni.some((c) => c.stato === 'al_voto' && c.voto_scade_il && ora > Date.parse(c.voto_scade_il) + 500) ?? false
  const ultima = useRef(0)
  useEffect(() => {
    if ((!manca && !votoScaduto) || Date.now() - ultima.current < 5_000) return
    ultima.current = Date.now()
    chiama('missioni_azione', { azione: 'avanza' }).then(tutto?.ricarica)
  })
  if (!tutto || !io) return null

  const coinvolto = (c: Contestazione) => {
    const m = tutto.missioni.find((x) => x.id === c.missione_id)
    return !m || [c.da, m.profilo_id, m.testimone_id].includes(io)
  }
  const cambiati = tutto.missioni.filter((m) => m.profilo_id === io && m.cambio).length
  const comprate = tutto.spese.filter((s) => s.profilo_id === io && s.riferimento.startsWith('missione:')).length
  const mieAccuse = tutto.accuse.filter((a) => a.da === io)
  const daConfermare = tutto.missioni.filter((m) => m.testimone_id === io && m.stato === 'da_confermare')
  const accuseAMe = tutto.accuse.filter((a) => a.a === io && a.stato === 'in_attesa')
  const daVotare = tutto.contestazioni.filter((c) => c.stato === 'al_voto' && !(io in c.voti) && !coinvolto(c))
  const svelate = tutto.missioni.filter((m) => m.svelata_il).sort((a, b) => Date.parse(b.svelata_il!) - Date.parse(a.svelata_il!))
  return {
    ...tutto, io, mia, ferme, ora, daConfermare, accuseAMe, daVotare, svelate,
    /** Quante cose aspettano una risposta da questo telefono. */
    urgenze: daConfermare.length + accuseAMe.length + daVotare.length,
    mieLire: tutto.lire[io] ?? 0,
    /** Zero finché ci sono cambi gratis. */
    costoCambio: cambiati < tutto.stato.cambi ? 0 : tutto.stato.cambio_lire * 2 ** (cambiati - tutto.stato.cambi),
    /** Null finché ne restano di gratis o ce n'è una in corso. */
    costoExtra: mia || chiuse < tutto.stato.a_testa ? null : tutto.stato.missione_lire * 2 ** comprate,
    sgamateRimaste: tutto.stato.sgamate - mieAccuse.length,
    /** Punti che costa il prossimo errore. */
    penale: tutto.stato.penali[Math.min(mieAccuse.filter((a) => a.stato === 'sbagliata').length, tutto.stato.penali.length - 1)],
    puoContestare: (m: Missione) => ora < Date.parse(m.svelata_il!) + tutto.stato.contesta_min * 60_000 && m.profilo_id !== io
      && ['riuscita', 'bruciata'].includes(m.stato) && !tutto.contestazioni.some((c) => c.missione_id === m.id && ['aperta', 'al_voto'].includes(c.stato)),
  }
}

export type MieMissioni = NonNullable<ReturnType<typeof useMieMissioni>>

/** Azioni del telefono, con il messaggio d'errore da mostrare. */
export function useAzione(ricarica: () => void) {
  const [errore, setErrore] = useState<string | null>(null)
  const [invio, setInvio] = useState(false)
  const fai = async (azione: string, valori: Record<string, unknown> = {}) => {
    setInvio(true)
    const e = await chiama('missioni_azione', { azione, valori })
    setErrore(e)
    setInvio(false)
    ricarica()
    return !e
  }
  return { fai, errore, invio }
}

export const comeAndata = (m: Missione) => m.stato === 'riuscita' ? (m.valida ? 'riuscita' : 'contestata, non vale') : m.stato === 'bruciata' ? 'sgamata' : m.stato === 'cambiata' ? 'cambiata' : 'mai finita'
