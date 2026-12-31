import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../comune/supabase'
import { direttaViva, riapriDiretta, suCambio, suDiretta } from '../../comune/collegamento'
import { rimedioDi, useDiagnosi } from '../../comune/diagnosi'
import { useDiretta } from '../../comune/diretta'
import { adesso, useAdesso } from '../../comune/orologio'
import { useSessione } from '../../comune/sessione'
import * as sonda from './sonda'

// Tutta la logica dello Squizz lato client. Gli schermi (Ospite, Tv, Regia) disegnano soltanto:
// per cambiare grafica si toccano loro e squizz.css, non questo file.

export type Esito = { p: string; ok: boolean; punti: number; ms: number; scelta: number | null; valore: number | null }
export type Round = {
  id: number
  anno: number
  posizione: number
  /** Solo nel misto (anno 0): l'anno da cui arriva la domanda. */
  anno_vero: number | null
  tipo: 'domanda' | 'prezzo' | 'brano' | 'cartone' | 'videogioco' | 'colonna' | 'citazione'
  testo: string
  opzioni: string[] | null
  file: string | null
  stato: 'aperto' | 'chiuso' | 'annullato'
  inizia_il: string
  scade_il: string
  /** Chi ha già risposto (id dei profili), senza dire cosa. */
  risposto: string[]
  giusta: number | null
  soluzione: string | null
  esiti: Esito[] | null
}
export type Categoria = 'cultura' | 'prezzi' | 'hit' | 'cartoni' | 'videogiochi' | 'colonne' | 'citazioni'
export type Stato = {
  /** 0 = fuori serie, domande avanzate da tutti gli anni; 1 = colonne sonore dei videogiochi. */
  anno: number | null
  attivo: boolean
  quante: number
  tempo_s: number
  pausa_s: number
  prossimo_il: string | null
  brani_pronti: boolean
  /** Domande fuori serie che restano; null = serie normale dell'anno. */
  extra: number | null
  /** Fuori serie: le categorie scelte in regia; null = serie dell'anno. */
  categorie: Categoria[] | null
  /** Secondi per leggere la domanda prima di poter rispondere. Di solito 2,5: li allunga il medico. */
  lettura_s?: number
}

/**
 * fermo: nessuna domanda da mostrare · pronti: si legge la domanda, non si risponde ancora · rispondi: tempo che corre
 * conti: tempo scaduto, arriva la soluzione · esito · pausa: fermato a metà dalla regia · fine: anno completato
 */
export type Fase = 'fermo' | 'pronti' | 'rispondi' | 'conti' | 'esito' | 'annullata' | 'pausa' | 'fine'

const OGNI_MS = 3_000
/** Con la diretta viva una lettura di controllo ogni tanto basta. */
const CALMA_MS = 15_000
/** Il server accetta risposte fino a 1,2 secondi dopo la scadenza. */
const TOLLERANZA_MS = 1_200
/** Se una domanda doveva aprirsi o chiudersi e la diretta tace, lo schermo va a guardare da solo: di solito bastano 0,3 secondi, si aspetta un secondo. */
const PARACADUTE_MS = 1_000
/** Quante volte per scadenza: se il server sta aspettando apposta (premio in scena, ultimo minuto) non lo si tempesta. */
const PARACADUTI = 2
/** Rimedio "fitto": la diretta non è affidabile, si rilegge di continuo finché dura lo Squizz. */
const FITTO_MS = 1_500

/** Con la diretta in ritardo i messaggi vecchi arrivano dopo le letture: una domanda non torna mai indietro. */
const avanti = (v: Round | null, n: Round | null): Round | null => {
  if (!v || !n) return n
  if (v.id !== n.id) return v.id > n.id ? v : n
  if (n.stato !== 'aperto') return n
  return v.stato !== 'aperto' || n.risposto.length < v.risposto.length ? v : n
}

/**
 * @param ritardoSpinta dopo quanti ms dalla scadenza questo schermo chiede al server di andare avanti.
 * La TV lo fa subito; i telefoni solo se la TV tace, così il gioco non si pianta mai. null = mai.
 */
export function useSquizz(ritardoSpinta: number | null) {
  const [stato, setStato] = useState<Stato | null>(null)
  const [round, setRound] = useState<Round | null>(null)
  const { profilo } = useSessione()
  const diagnosi = useDiagnosi()
  const fitto = !!rimedioDi(diagnosi, 'fitto', profilo?.id)
  const ricollega = rimedioDi(diagnosi, 'ricollega', profilo?.id)
  const ora = useAdesso(200)
  const notizie = useRef(0)
  const letto = useRef(0)
  /** Quando il database arranca le letture si diradano da sole: mai due insieme, mai a raffica. */
  const inCorso = useRef(0)
  const provato = useRef(0)
  const lentezza = useRef(0)
  const ultimaSpinta = useRef(0)
  /** Ciò che si sa già, per confrontarlo con ciò che arriva. */
  const noto = useRef<{ stato: Stato | null; round: Round | null; letta: boolean }>({ stato: null, round: null, letta: false })

  /** Tiene la domanda più avanti tra quella che c'è e quella che arriva. `certa` = è l'ultima parola del database. */
  const ricevi = useCallback((nuovo: Round | null, come: sonda.Strada, certa = false) => {
    const { stato: s, round: v, letta } = noto.current
    const vale = certa ? nuovo : avanti(v, nuovo)
    if (vale && vale.id !== v?.id && vale.stato === 'aperto' && ritardoSpinta !== null) {
      const inizia = Date.parse(vale.inizia_il)
      sonda.domandaArrivata(vale.id, inizia, inizia - (s?.lettura_s ?? 2.5) * 1000, v && s?.prossimo_il ? Date.parse(s.prossimo_il) : null, letta ? come : 'inizio')
    }
    if (vale && vale.stato !== 'aperto') sonda.chiudi(vale.id)
    noto.current.round = vale
    setRound(vale)
  }, [ritardoSpinta])
  const ricorda = useCallback((s: Stato) => { noto.current.stato = s; setStato(s) }, [])

  const carica = useCallback(async (come: sonda.Strada = 'lettura') => {
    const prima = notizie.current
    const inizio = performance.now()
    inCorso.current++
    const fermati = AbortSignal.timeout(5_000)
    const [s, r] = await Promise.all([
      supabase.from('squizz_stato').select('*').eq('id', 1).abortSignal(fermati).maybeSingle(),
      supabase.from('squizz_round').select('*').order('id', { ascending: false }).limit(1).abortSignal(fermati).maybeSingle(),
    ]).finally(() => { inCorso.current--; provato.current = Date.now(); lentezza.current = performance.now() - inizio })
    const durata = performance.now() - inizio
    if (!s.error && !r.error) letto.current = Date.now()
    // Se nel frattempo è arrivato un messaggio in diretta non si butta la lettura: in dieci le risposte degli altri arrivano di continuo, e si
    // resterebbe fermi alla domanda di prima. Vale ciò che è più avanti.
    const quieto = prima === notizie.current
    const nuovo = r.data as Round | null
    const oltre = !!nuovo && avanti(noto.current.round, nuovo) === nuovo && nuovo.id !== noto.current.round?.id
    if (s.data && (quieto || oltre || !noto.current.stato)) ricorda(s.data as Stato)
    if (!r.error) ricevi(nuovo, come, quieto)
    sonda.lettura(durata, !s.error && !r.error)
    if (!s.error && !r.error) noto.current.letta = true
  }, [ricevi, ricorda])

  useEffect(() => {
    const leggi = () => { carica().catch(() => undefined) }
    const torna = () => { if (document.visibilityState === 'visible') leggi() }
    leggi()
    const via = [
      suCambio((c) => {
        if (c.table === 'squizz_stato' && c.eventType === 'UPDATE') {
          notizie.current++
          ricorda(c.new as Stato)
        }
        if (c.table !== 'squizz_round') return
        notizie.current++
        if (c.eventType === 'DELETE') return leggi()
        const nuovo = c.new as Round
        ricevi(nuovo, 'diretta')
        if (c.eventType === 'INSERT') sonda.direttaArrivata(nuovo.id, c.commit_timestamp)
      }),
      suDiretta(leggi),
    ]
    const t = window.setInterval(() => { if (inCorso.current || Date.now() - provato.current < lentezza.current * 4) return; if (fitto || !direttaViva() || Date.now() - letto.current > CALMA_MS) leggi() }, fitto ? FITTO_MS : OGNI_MS)
    document.addEventListener('visibilitychange', torna)
    window.addEventListener('online', torna)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', torna)
      window.removeEventListener('online', torna)
      via.forEach((f) => f())
    }
  }, [carica, ricevi, ricorda, fitto])

  useEffect(() => (ritardoSpinta === null ? undefined : sonda.accendiSonda()), [ritardoSpinta])
  // Una volta per comando: quelli dati prima di aprire questo schermo non contano.
  const fatto = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (!diagnosi) return
    if (fatto.current !== undefined && ricollega && ricollega !== fatto.current) riapriDiretta()
    fatto.current = ricollega
  }, [diagnosi, ricollega])

  // Chi manda avanti: il server fa i conti, qui si dice solo "guarda l'ora".
  const dovuto = round?.stato === 'aperto' ? Date.parse(round.scade_il) + TOLLERANZA_MS
    : stato?.attivo ? Date.parse(stato.prossimo_il ?? '') || 0 : Infinity
  useEffect(() => {
    if (ritardoSpinta === null || !stato || ora < dovuto + ritardoSpinta) return
    if (Date.now() - ultimaSpinta.current < 1_000 + ritardoSpinta) return
    ultimaSpinta.current = Date.now()
    const inizio = performance.now()
    supabase.rpc('squizz_avanza').then(() => { sonda.spinta(performance.now() - inizio); return carica('spinta') }).then(undefined, () => undefined)
  }, [ora, dovuto, ritardoSpinta, stato, carica])

  // Chi non manda avanti subito aspetta la diretta, ma non per forza: se tarda va a leggere.
  const [sfasa] = useState(() => Math.random() * 500)
  const paracadute = useRef({ per: 0, volte: 0, il: 0 })
  useEffect(() => {
    if (ritardoSpinta === 0 || !dovuto || !stato || ora < dovuto + PARACADUTE_MS + sfasa) return
    const p = paracadute.current
    if (p.per !== dovuto) Object.assign(p, { per: dovuto, volte: 0, il: 0 })
    if (p.volte >= PARACADUTI || inCorso.current || Date.now() - p.il < PARACADUTE_MS) return
    p.volte++
    p.il = Date.now()
    carica('paracadute').catch(() => undefined)
  }, [ora, dovuto, ritardoSpinta, stato, sfasa, carica])

  const fase = calcolaFase(stato, round, ora)
  const inizio = round ? Date.parse(round.inizia_il) : 0
  const fine = round ? Date.parse(round.scade_il) : 0
  return {
    stato, round, fase,
    /** Secondi interi che mancano al via (fase pronti) o alla scadenza (fase rispondi). */
    secondi: Math.max(0, Math.ceil(((fase === 'pronti' ? inizio : fine) - ora) / 1000)),
    /** Da 1 (tempo pieno) a 0 (scaduto). */
    resta: fine > inizio ? Math.min(1, Math.max(0, (fine - ora) / (fine - inizio))) : 0,
  }
}

function calcolaFase(stato: Stato | null, round: Round | null, ora: number): Fase {
  if (!stato || stato.anno === null) return 'fermo'
  if (round?.stato === 'aperto') {
    if (ora < Date.parse(round.inizia_il)) return 'pronti'
    return ora < Date.parse(round.scade_il) ? 'rispondi' : 'conti'
  }
  if (!round || round.anno !== stato.anno) return stato.attivo ? 'fermo' : 'pausa'
  if (!stato.attivo && !stato.prossimo_il) return 'fine'
  // L'ultimo risultato resta visibile per la sua pausa anche quando la regia ha già premuto "ferma".
  if (!stato.attivo && ora > Date.parse(stato.prossimo_il ?? '')) return 'pausa'
  return round.stato === 'annullato' ? 'annullata' : 'esito'
}

export type Risposta = { scelta?: number; valore?: number }
type Invio = Risposta & { round: number; esito: 'in viaggio' | 'arrivata' | 'tardi'; /** Quando il dito ha toccato, sull'ora del server: conta questo, non l'arrivo. */ toccata?: number }
const CASSETTO = 'squizz-risposta'
/** Se il server non risponde entro tanto si rimanda, senza abbandonare il tentativo di prima: vale il primo che arriva. Mai più di due insieme, se no dieci telefoni occupano tutto il database. */
const RIMANDA_MS = 1_500
const INSIEME = 2
/** Il server non accetta più una risposta toccata da più tempo: si smette di provare. */
const RINUNCIA_MS = 20_000

/** La propria risposta: si vede subito, si rimanda da sola finché il server non la conferma, sopravvive a una ricarica. */
export function useRisposta(round: Round | null) {
  const [invio, setInvio] = useState<Invio | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(CASSETTO) ?? 'null') } catch { return null }
  })
  const mio = round && invio?.round === round.id ? invio : null

  const segna = useCallback((i: Invio) => {
    setInvio(i)
    try { sessionStorage.setItem(CASSETTO, JSON.stringify(i)) } catch { /* navigazione privata: pazienza */ }
  }, [])

  const rispondi = useCallback((r: Risposta) => {
    if (round && !mio) segna({ ...r, round: round.id, esito: 'in viaggio', toccata: adesso() })
  }, [round, mio, segna])

  // Anche quando sullo schermo c'è già la domanda dopo: quella di prima non si perde per strada.
  const daMandare = invio?.esito === 'in viaggio' ? invio : null
  useEffect(() => {
    if (!daMandare) return
    let vivo = true
    const { round, scelta, valore, toccata = adesso() } = daMandare
    let tentativi = 0
    let inViaggio = 0
    const chiudi = (i: Invio) => { if (vivo) { vivo = false; clearInterval(t); segna(i) } }
    const manda = async () => {
      if (adesso() - toccata > RINUNCIA_MS) return chiudi({ ...daMandare, esito: 'tardi' })
      if (inViaggio >= INSIEME) return
      tentativi++
      inViaggio++
      const { data, error } = await supabase.rpc('squizz_rispondi', { round, scelta: scelta ?? null, valore: valore ?? null, toccata: new Date(toccata).toISOString() })
        .abortSignal(AbortSignal.timeout(6_000)).then((r) => { inViaggio--; return r }, (e) => { inViaggio--; throw e })
      if (error || !data) return
      if (vivo) sonda.risposta(round, adesso() - toccata, tentativi)
      if (data.tardi) chiudi({ ...daMandare, esito: 'tardi' })
      // Se il server ne aveva già una, vale quella.
      else chiudi({ round, esito: 'arrivata', scelta: data.scelta ?? undefined, valore: data.valore ?? undefined })
    }
    const prova = () => { manda().catch(() => undefined) }
    const t = window.setInterval(prova, RIMANDA_MS)
    prova()
    window.addEventListener('online', prova)
    return () => { vivo = false; clearInterval(t); window.removeEventListener('online', prova) }
  }, [daMandare, segna])

  return { mia: mio, rispondi }
}

export type RigaAnno = { p: string; punti: number; giuste: number }

/** Classifica del solo anno, a fine anno. Si rilegge ogni tanto: la regia può annullare una domanda vecchia. */
/** `ora` è la domanda appena chiusa: conta subito, senza aspettare la prossima lettura. */
export function useClassificaAnno(anno: number | null, attiva: boolean, ora?: { id: number; esiti: Esito[] | null } | null): RigaAnno[] | null {
  const [round, setRound] = useState<{ id: number; esiti: Esito[] | null }[] | null>(null)
  useEffect(() => {
    if (!attiva || anno === null) return setRound(null)
    let vivo = true
    let attesa: number | undefined
    const leggi = async () => {
      const { data } = await supabase.from('squizz_round').select('id, esiti').eq('anno', anno).eq('stato', 'chiuso')
      if (!vivo) return
      if (data) setRound(data)
      attesa = window.setTimeout(leggi, data ? 10_000 : 2_000)
    }
    leggi()
    return () => { vivo = false; clearTimeout(attesa) }
  }, [anno, attiva])
  return useMemo(() => {
    if (!round) return null
    const somma = new Map<string, RigaAnno>()
    for (const e of [...round.filter((r) => r.id !== ora?.id), ...(ora ? [ora] : [])].flatMap((r) => r.esiti ?? [])) {
      const riga = somma.get(e.p) ?? { p: e.p, punti: 0, giuste: 0 }
      somma.set(e.p, { p: e.p, punti: riga.punti + e.punti, giuste: riga.giuste + (e.ok ? 1 : 0) })
    }
    return [...somma.values()].sort((a, b) => b.punti - a.punti || b.giuste - a.giuste)
  }, [round, ora])
}

/** I migliori dell'anno per categoria di domande, con i punti che valgono in classifica generale. */
export function useMigliori(anno: number | null, attiva: boolean): { p: string; categoria: string; punti: number }[] {
  const [righe] = useDiretta(['punti'], async () => {
    if (!attiva || anno === null) return []
    const { data } = await supabase.from('punti').select('profilo_id, motivo, punti').eq('gioco', 'squizz').like('riferimento', `categoria:${anno}:%`).order('riferimento')
    return data?.map((r) => ({ p: r.profilo_id as string, categoria: `Migliore in ${r.motivo.split('migliore in ')[1]}`, punti: r.punti as number })) ?? null
  }, 5_000, { chiave: `${anno}${attiva}`, raccogliMs: 400 })
  return attiva && righe ? righe : []
}

/** Il disegno dell'oggetto da prezzare, letto una volta sola. null = non c'è (o non è ancora arrivato). */
export function useImmagine(round: Round | null): string | null {
  const [immagine, setImmagine] = useState<{ round: number; dati: string | null } | null>(null)
  const id = round?.tipo === 'prezzo' ? round.id : null
  useEffect(() => {
    if (id === null) return
    let vivo = true
    let attesa: number | undefined
    const inizio = performance.now()
    const leggi = async () => {
      const { data, error } = await supabase.from('squizz_immagini').select('immagine').eq('round_id', id).maybeSingle()
      if (!vivo) return
      if (error) attesa = window.setTimeout(leggi, 1_500)
      else { setImmagine({ round: id, dati: data?.immagine ?? null }); sonda.pronto('immagine', id, performance.now() - inizio) }
    }
    leggi()
    return () => { vivo = false; clearTimeout(attesa) }
  }, [id])
  return immagine && immagine.round === id ? immagine.dati : null
}

/** Una domanda già uscita, vista dalla regia: solo il numero, perché chi la tiene gioca. */
export type Uscita = { posizione: number; annullata: boolean }
/** Comandi della regia. Restituisce falso se il comando non è arrivato. */
export async function comandaSquizz(azione: string, valori: Record<string, unknown> = {}): Promise<boolean> {
  const { error } = await supabase.rpc('squizz_regia', { azione, valori })
  return !error
}

/** 1000 diventa 1.000: toLocaleString in italiano lascia le quattro cifre senza punto. */
export const migliaia = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.')
export const lire = (n: number) => `${migliaia(n)} lire`
/** 45000000 diventa "45 milioni": con gli zeri è facile sbagliarsi. Le cifre che non si leggono bene restano fuori. */
export function aParole(n: number): string {
  const scala: [number, string, string][] = [[1e9, 'miliardo', 'miliardi'], [1e6, 'milione', 'milioni'], [1e3, 'mila', 'mila']]
  const pezzi: string[] = []
  for (const [quanto, uno, tanti] of scala) {
    const q = Math.floor(n / quanto)
    if (q) pezzi.push(quanto === 1e3 && q === 1 ? 'mille' : `${q} ${q === 1 ? uno : tanti}`)
    n %= quanto
  }
  if (n) pezzi.push(String(n))
  return pezzi.join(' e ')
}
/** Prezzo azzeccato alla lira. */
export const esatto = (r: Round, e: Esito | null | undefined) => r.tipo === 'prezzo' && e?.valore != null && String(e.valore) === r.soluzione
/** La soluzione di un prezzo arriva come numero: qui diventa leggibile. */
export const soluzione = (r: Round) => (r.tipo === 'prezzo' && r.soluzione ? lire(Number(r.soluzione)) : r.soluzione)
const TAGLI = [500000, 100000, 50000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1]
/** Banconote e monete che fanno esattamente `valore`, dal taglio più grande. Le 500.000 esistono dal 1997. */
export function contanti(valore: number, anno: number): [taglio: number, quanti: number][] {
  let resto = valore
  return TAGLI.filter((t) => t < 500000 || anno >= 1997 || anno < 1989).flatMap((t) => {
    const quanti = Math.floor(resto / t)
    resto -= quanti * t
    return quanti ? [[t, quanti] as [number, number]] : []
  })
}
/** L'anno zero e i videogiochi si giocano senza punti. */
export const senzaPunti = (anno: number | null) => anno === 1989 || anno === 1
/** Dentro un anno: brani di scorta dalla posizione 31, domande fuori serie dalla 61. */
export const nomePosizione = (n: number, anno?: number) => (n > 30 && !(anno !== undefined && anno < 1989) ? n > 60 ? `Domanda extra ${n - 60}` : `Brano extra ${n - 30}` : `Domanda ${n}`)
export const nomeAnno = (anno: number | null) => (anno === 0 ? 'FUORI SERIE' : anno === 1 ? 'VIDEOGIOCHI' : String(anno ?? ''))
export const titoloTipo = { domanda: 'SQUIZZ', prezzo: 'OGAY, IL PREZZO È HOUSTON', brano: 'CHE CANZONE È?', cartone: 'CHE CARTONE È?', videogioco: 'CHE VIDEOGIOCO È?', colonna: 'CHE FILM È?', citazione: 'IN CHE FILM LO DICONO?' } as const
