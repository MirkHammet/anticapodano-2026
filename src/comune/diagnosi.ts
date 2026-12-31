import { useEffect } from 'react'
import { creaFonte, useFonte } from './diretta'
import { supabase } from './supabase'

// Il registro fine: spento non fa niente, acceso scrive poche righe per domanda, in un momento tranquillo. Lo legge il medico (src/moduli/squizz/medico.ts).
// Se le tabelle non ci sono ancora, tutto resta spento.

/** fitto: non fidarsi della diretta, rileggere spesso. leggero: niente animazioni. ricollega: riaprire la diretta, una volta. */
export type NomeRimedio = 'fitto' | 'leggero' | 'ricollega'
export type Rimedi = Partial<Record<NomeRimedio, Record<string, string>>>
export type StatoDiagnosi = {
  acceso: boolean
  /** Chi l'ha acceso solo sul proprio telefono. */
  persone: string[]
  /** I rimedi sicuri si applicano senza chiedere. */
  da_solo: boolean
  rimedi: Rimedi
  /** Il modello che risponde sul Mac, e da quando lo si sa. */
  llm: string | null
  llm_il: string | null
  visita_il: string | null
}
const fonte = creaFonte(['diagnosi_stato'], async () => (await supabase.from('diagnosi_stato').select('*').eq('id', 1).maybeSingle()).data as StatoDiagnosi | null, { ogniMs: 8_000 })
export const rileggiDiagnosi = () => fonte.ricarica()
export const useDiagnosi = () => useFonte(fonte)[0]

/** Da quando un rimedio vale per questa persona, o null. */
export const rimedioDi = (stato: StatoDiagnosi | null, nome: NomeRimedio, chi: string | undefined): string | null => {
  const r = stato?.rimedi[nome]
  return (chi && r?.[chi]) || r?.['*'] || null
}

export type Riga = { tipo: 'domanda' | 'errore'; round?: number; dati: Record<string, unknown> }
const MASSIMO = 40
let acceso = false
let schermo: 'telefono' | 'tv' = 'telefono'
let coda: Riga[] = []
let parte: number | undefined
let inViaggio = false

/** Vero se questo schermo deve prendere nota. */
export const registra = () => acceso

export function scrivi(riga: Riga) {
  if (!acceso) return
  coda = [...coda, riga].slice(-MASSIMO)
  // Gli schermi non scrivono tutti insieme, né mentre arriva la domanda dopo.
  parte ??= window.setTimeout(manda, 700 + Math.random() * 1_500)
}
async function manda() {
  parte = undefined
  if (inViaggio || !coda.length) return
  inViaggio = true
  const pacco = coda
  coda = []
  const { error } = await supabase.rpc('diagnosi_scrivi', { schermo, righe: pacco }).abortSignal(AbortSignal.timeout(8_000))
  inViaggio = false
  // Senza rete si tiene da parte: parte con la domanda dopo. È proprio la riga che interessa di più.
  if (error) coda = [...pacco, ...coda].slice(-MASSIMO)
  else if (coda.length) parte ??= window.setTimeout(manda, 1_000)
}

/** Un messaggio d'errore può citare ciò che stava leggendo: si tiene solo la parte scritta dal programma. */
const pulito = (m: unknown) => String(m).split('\n')[0].replace(/["'«`].*["'»`]/g, '(...)').slice(0, 160)

/** Una volta per pagina: segue l'interruttore, e prende nota degli errori. */
export function useRegistro(chi: string | undefined, dove: 'telefono' | 'tv') {
  const stato = useDiagnosi()
  // La TV prende nota anche quando l'ha acceso un telefono solo: senza i suoi tempi non si capisce di chi è la colpa.
  const si = !!stato && (stato.acceso || (dove === 'tv' ? stato.persone.length > 0 : !!chi && stato.persone.includes(chi)))
  useEffect(() => {
    schermo = dove
    acceso = si
    if (!si) { coda = []; return }
    const errore = (e: ErrorEvent) => scrivi({ tipo: 'errore', dati: { dice: pulito(e.message), dove: `${(e.filename ?? '').split('/').pop()?.slice(0, 60)}:${e.lineno}` } })
    const promessa = (e: PromiseRejectionEvent) => scrivi({ tipo: 'errore', dati: { dice: pulito(e.reason?.message ?? e.reason) } })
    window.addEventListener('error', errore)
    window.addEventListener('unhandledrejection', promessa)
    return () => { acceso = false; window.removeEventListener('error', errore); window.removeEventListener('unhandledrejection', promessa) }
  }, [si, dove])
  // Solo i telefoni: la TV resta quella che è.
  const leggero = dove === 'telefono' && !!rimedioDi(stato, 'leggero', chi)
  useEffect(() => { document.documentElement.classList.toggle('leggero', leggero) }, [leggero])
  return si
}
