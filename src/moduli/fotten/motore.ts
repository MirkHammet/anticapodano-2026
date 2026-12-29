import { chiama, creaFonte, useFonte } from '../../comune/diretta'
import { usePersone } from '../../comune/persone'
import { supabase } from '../../comune/supabase'

// Torneo di Fotten, lato client. Il server tiene calendario, risultati e punti; il gioco gira in un riquadro della TV (`Gioco.tsx`).

export type Come = 'telefono' | 'controller'
export type Incontro = {
  id: string; ordine: number; a: string; b: string
  stato: 'da_fare' | 'fatto' | 'saltato'
  tentativo: number
  pronto_a: Come | null; pronto_b: Come | null
  round_a: number | null; round_b: number | null
  /** Vuoto in un incontro fatto = pareggio. */
  vincitore: string | null
  a_mano: boolean
  giocato_il: string | null
}
export type StatoFotten = {
  /** tabellone = schermo dell'app e musica di sottofondo; gioco = schermo e audio sono di Fotten. */
  fase: 'tabellone' | 'gioco'
  libera: boolean; incontro_id: string | null; torna_il: string | null; stanza: string | null
  volume: number; a_testa: number; pausa_s: number; ricarica: number
  /** Vittoria 2-0, vittoria 2-1, pareggio. */
  punti_vittoria: number; punti_vittoria_stretta: number; punti_pari: number
}
/** Posto in classifica: a parità di tutto, stesso posto. */
export type RigaTorneo = { id: string; nome: string; posto: number; giocate: number; totali: number; vinte: number; pari: number; round: number; punti: number }

const torneo = creaFonte<{ stato: StatoFotten; incontri: Incontro[] }>(['fotten_stato', 'fotten_incontri'], async () => {
  const [s, i] = await Promise.all([
    supabase.from('fotten_stato').select('*').eq('id', 1).maybeSingle(),
    supabase.from('fotten_incontri').select('*').order('ordine').order('id'),
  ])
  return s.data && i.data ? { stato: s.data as StatoFotten, incontri: i.data as Incontro[] } : null
}, { ogniMs: 2_500 })

/** Chi ha perso ha vinto un round: 2-1. Come `private.fotten_punti` sul server. */
const stretta = (i: Incontro) => ((i.vincitore === i.a ? i.round_b : i.round_a) ?? 0) > 0

/** Punti, poi vittorie, poi differenza round, poi lo scontro diretto quando sono in due. */
export function classifica(incontri: Incontro[], stato: StatoFotten, nome: (id: string) => string): RigaTorneo[] {
  const validi = incontri.filter((i) => i.stato !== 'saltato')
  const righe = [...new Set(validi.flatMap((i) => [i.a, i.b]))].map((id): RigaTorneo => {
    const miei = validi.filter((i) => i.a === id || i.b === id)
    const fatti = miei.filter((i) => i.stato === 'fatto')
    const vittorie = fatti.filter((i) => i.vincitore === id)
    const vinte = vittorie.length
    const strette = vittorie.filter(stretta).length
    const pari = fatti.filter((i) => !i.vincitore).length
    const round = fatti.reduce((s, i) => s + ((i.round_a ?? 0) - (i.round_b ?? 0)) * (i.a === id ? 1 : -1), 0)
    return { id, nome: nome(id), posto: 0, giocate: fatti.length, totali: miei.length, vinte, pari, round, punti: (vinte - strette) * stato.punti_vittoria + strette * stato.punti_vittoria_stretta + pari * stato.punti_pari }
  })
  const distanza = (x: RigaTorneo, y: RigaTorneo) => y.punti - x.punti || y.vinte - x.vinte || y.round - x.round
  const diretto = (x: RigaTorneo, y: RigaTorneo) => {
    if (righe.filter((r) => distanza(r, x) === 0).length !== 2) return 0
    const tra = validi.filter((i) => i.stato === 'fatto' && [i.a, i.b].includes(x.id) && [i.a, i.b].includes(y.id))
    return tra.filter((i) => i.vincitore === y.id).length - tra.filter((i) => i.vincitore === x.id).length
  }
  righe.sort((x, y) => distanza(x, y) || diretto(x, y) || x.nome.localeCompare(y.nome))
  righe.forEach((r, i) => { const su = righe[i - 1]; r.posto = su && !distanza(su, r) && !diretto(su, r) ? su.posto : i + 1 })
  return righe
}

export function useTorneo() {
  const [dati, ricarica] = useFonte(torneo)
  const { persone, nome } = usePersone()
  if (!dati) return null
  const { stato, incontri } = dati
  const fatti = incontri.filter((i) => i.stato === 'fatto').sort((x, y) => Date.parse(x.giocato_il!) - Date.parse(y.giocato_il!))
  const daFare = incontri.filter((i) => i.stato === 'da_fare')
  const inFila = [...fatti, ...daFare]
  // Appena spenta la modalità test il server può non aver ancora scelto il prossimo.
  const attuale = stato.libera ? null : incontri.find((i) => i.id === stato.incontro_id) ?? daFare[0] ?? null
  const righe = classifica(incontri, stato, nome)
  const finito = fatti.length > 0 && !daFare.length
  return {
    stato, incontri, fatti, daFare, attuale, righe, persone, nome, ricarica, finito,
    /** A chi va il torneo: più di uno se sono pari in tutto. */
    primi: finito ? righe.filter((r) => r.posto === 1) : [],
    /** Il numero scritto sul tabellone, dal primo giocato all'ultimo da fare. */
    numero: (i: Incontro) => inFila.findIndex((x) => x.id === i.id) + 1,
    quanti: inFila.length,
  }
}
export type Torneo = NonNullable<ReturnType<typeof useTorneo>>

/** Come va il torneo di uno sfidante; gli scontri diretti sono le volte che ha battuto `altro`. */
export function numeri({ fatti, righe }: Pick<Torneo, 'fatti' | 'righe'>, chi: string, altro: string) {
  const miei = fatti.filter((i) => i.a === chi || i.b === chi)
  const esiti = miei.map((i) => (!i.vincitore ? 'N' : i.vincitore === chi ? 'V' : 'P'))
  return {
    posto: righe.find((r) => r.id === chi)?.posto,
    /** Dal più vecchio al più recente. */
    ultimi: esiti.slice(-5),
    vinti: esiti.filter((e) => e === 'V').length,
    persi: esiti.filter((e) => e === 'P').length,
    round: miei.reduce((s, i) => s + ((i.a === chi ? i.round_a : i.round_b) ?? 0), 0),
    diretti: miei.filter((i) => i.vincitore === chi && (i.a === altro || i.b === altro)).length,
  }
}
export type Numeri = ReturnType<typeof numeri>

/** Vero mentre schermo e audio sono di Fotten: la musica tace e niente copre il gioco. */
export function useSuona(modulo: string): boolean {
  const [dati] = useFonte(torneo)
  return modulo === 'fotten' && dati?.stato.fase === 'gioco'
}

export type Accesso = { indirizzo: string | null; pad: string; giocatori: { id: string; sigla: string; pad: string }[] | null }
const accesso = creaFonte(['profili', 'fotten_stato'], async () => (await supabase.rpc('fotten_accesso')).data as Accesso | null, { ogniMs: 15_000, raccogliMs: 300 })
/** Dove sta il gioco e il proprio controller; alla regia anche quelli di tutti. */
export const useAccesso = () => useFonte(accesso)[0]

export const comandaFotten = async (azione: string, valori: Record<string, unknown> = {}) => {
  const errore = await chiama('fotten_regia', { azione, valori })
  torneo.ricarica()
  return errore
}

/** I round, prima quelli di `chi`. */
export const round = (i: Incontro, chi: string | null) => (chi === i.b ? `${i.round_b}-${i.round_a}` : `${i.round_a}-${i.round_b}`)
