import { chiama } from '../../comune/diretta'
import type { StatoDiagnosi } from '../../comune/diagnosi'
import { supabase } from '../../comune/supabase'
import { analizza, promptEasyAde, type Analisi, type Rimedio, type Visita } from './medico'

// La visita: legge il registro, chiede alle regole, accende i rimedi sicuri e scrive il referto. La fanno la TV (da sola) e la regia (col tasto).

export type Referto = {
  id: number; creato_il: string; causa: Analisi['causa']; frase: string; rimedio: string | null; applicato: boolean
  numeri: { analisi?: Analisi }
  spiegazione: string | null; modello: string | null; prompt: string | null
}
const ULTIME = 10

export type Fatta = { id: number | null; analisi: Analisi; visita: Visita; lettura_s: number }

/** Il registro com'è adesso. null = il server non ha risposto. */
export async function leggiRegistro(): Promise<{ dati: Visita; lettura_s: number } | null> {
  const [v, s] = await Promise.all([
    supabase.rpc('diagnosi_vedi', { ultime: ULTIME }).abortSignal(AbortSignal.timeout(6_000)),
    supabase.from('squizz_stato').select('lettura_s').eq('id', 1).abortSignal(AbortSignal.timeout(6_000)).maybeSingle(),
  ])
  return v.error || !v.data ? null : { dati: v.data as Visita, lettura_s: (s.data?.lettura_s as number | undefined) ?? 2.5 }
}

export const accendiRimedio = (r: Rimedio) => (r.nome === 'lettura' ? chiama('diagnosi_regia', { azione: 'lettura', valori: { secondi: r.secondi ?? 4 } }) : chiama('diagnosi_regia', { azione: 'rimedio', valori: { nome: r.nome, chi: r.chi } }))

/** Un rimedio già acceso per quelle persone. */
const giaAcceso = (r: Rimedio, stato: StatoDiagnosi) => r.nome !== 'lettura' && r.chi.every((c) => stato.rimedi[r.nome as 'fitto']?.[c] || stato.rimedi[r.nome as 'fitto']?.['*'])

/**
 * @param prima l'ultima diagnosi già scritta: la TV visita dopo ogni domanda, ma un referto uguale non lo ripete.
 * Restituisce null se il server non ha risposto.
 */
export async function visita(stato: StatoDiagnosi, prima?: string | null): Promise<Fatta | null> {
  const letto = await leggiRegistro()
  if (!letto) return null
  const { dati, lettura_s } = letto
  const analisi = analizza(dati, stato.rimedi, lettura_s)
  const nuovi = analisi.rimedi.filter((r) => !giaAcceso(r, stato))
  if (prima !== undefined && firma(analisi) === prima && !nuovi.length) return { id: null, analisi, visita: dati, lettura_s }
  // Un rimedio che allunga la lettura o rilegge più spesso non cambia punti né regole: se il medico può fare da solo, si accende e basta.
  const esiti = stato.da_solo ? await Promise.all(nuovi.map(accendiRimedio)) : []
  const { data } = await supabase.rpc('diagnosi_referto', { dati: {
    causa: analisi.causa, frase: analisi.frase, rimedio: nuovi.map((r) => r.nome).join(',') || null, applicato: esiti.length > 0 && esiti.every((e) => e === null), numeri: { analisi },
    prompt: analisi.easyAde ? promptEasyAde(analisi, dati, stato.rimedi, lettura_s) : null,
  } })
  return { id: (data as number | null) ?? null, analisi, visita: dati, lettura_s }
}
/** Due visite dicono la stessa cosa se cambiano solo i millisecondi. */
export const firma = (a: Analisi) => `${a.causa} ${a.easyAde} ${a.rimedi.map((r) => `${r.nome}:${r.chi.join()}`).join()} ${a.altro.length}`
