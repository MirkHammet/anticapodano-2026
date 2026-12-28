import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, creaFonte, useFonte } from '../../comune/diretta'
import { useAdesso } from '../../comune/orologio'

// Tutta la logica dello scontro lato client. Gli schermi (Ospite, Tv, Regia) disegnano soltanto.

export type Icona = { id: number; nome: string; categoria: string; frase: string; anno: number }
export type Scontro = {
  id: number
  anno: number
  /** sfidanti: le due dell'anno. campione: chi ha vinto (a) contro la campionessa in carica (b). */
  fase: 'sfidanti' | 'campione'
  a: Icona
  b: Icona
  stato: 'aperto' | 'chiuso' | 'pari' | 'annullato'
  inizia_il: string
  scade_il: string
  votato: string[]
  /** Da qui in giù solo a voto chiuso. */
  voti_a: number | null
  voti_b: number | null
  vince: number | null
  pari: boolean | null
  campione: number | null
  di_fila: number | null
}
export type StatoIcone = { anno: number | null; attivo: boolean; voto_s: number; prossimo_il: string | null }
/** fermo: niente sul ring · vota · conti: tempo scaduto, arriva l'esito · pari: si rivota tra poco, con le stesse due · esito (dopo può esserci la campionessa) */
export type Fase = 'fermo' | 'vota' | 'conti' | 'pari' | 'esito'
export type Disegni = { id: number; fermo: string | null; colpo: string | null; sconfitta: string | null; ritratto: string | null }

export const comandaIcone = (azione: string, valori: Record<string, unknown> = {}) => chiama('icone_regia', { azione, valori })

const ring = creaFonte(['icone_stato', 'icone_scontri'], async () => {
  const [s, c, v] = await Promise.all([
    supabase.from('icone_stato').select('*').eq('id', 1).maybeSingle(),
    supabase.from('icone_scontri').select('*').neq('stato', 'annullato').order('id', { ascending: false }).limit(1),
    // Chiusi e non pareggiati: da qui la serie della campionessa.
    supabase.from('icone_scontri').select('id, di_fila').eq('stato', 'chiuso').order('id', { ascending: false }).limit(2),
  ])
  return s.data && c.data && v.data ? { stato: s.data as StatoIcone, scontro: (c.data[0] ?? null) as Scontro | null, chiusi: v.data as { id: number; di_fila: number | null }[] } : null
}, { ogniMs: 3_000 })

/** @param ritardoSpinta come nello Squizz: dopo quanti ms dalla scadenza questo schermo chiede al server di andare avanti. null = mai. */
export function useIcone(ritardoSpinta: number | null) {
  const ora = useAdesso(200)
  const [dati, ricarica] = useFonte(ring)
  const stato = dati?.stato ?? null
  const scontro = dati?.scontro ?? null
  const scade = scontro ? Date.parse(scontro.scade_il) : 0
  const fase: Fase = !scontro ? 'fermo' : scontro.stato === 'pari' ? 'pari' : scontro.stato === 'chiuso' ? 'esito' : ora < scade ? 'vota' : 'conti'
  // Serie della campionessa in carica prima di questo scontro.
  const serie = dati?.chiusi.find((c) => c.id !== scontro?.id)?.di_fila ?? 0

  const termine = scontro?.stato === 'aperto' ? scade + 1_050 : stato?.attivo && stato.prossimo_il ? Date.parse(stato.prossimo_il) : null
  const tocca = ritardoSpinta !== null && termine !== null && ora >= termine + ritardoSpinta
  useEffect(() => {
    if (!tocca) return
    const spingi = () => { supabase.rpc('icone_avanza').then(ricarica, () => undefined) }
    spingi()
    const t = window.setInterval(spingi, 2_000)
    return () => clearInterval(t)
  }, [tocca, termine, ricarica])
  return { stato, scontro, fase, serie, secondi: scontro ? Math.max(0, Math.ceil((scade - ora) / 1000)) : 0, ricarica }
}

/** I disegni di chi è sul ring, scaricati una volta sola. Senza disegni gli schermi mostrano il nome. */
export function useDisegni(scontro: Scontro | null, soloRitratto: boolean): Record<number, Disegni> {
  const [disegni, setDisegni] = useState<Record<number, Disegni>>({})
  const a = scontro?.a.id
  const b = scontro?.b.id
  const presi = useRef(disegni)
  presi.current = disegni
  useEffect(() => {
    const quali = [a, b].filter((x): x is number => x !== undefined && !presi.current[x])
    if (!quali.length) return
    let vivo = true
    let t: number | undefined
    const carica = async () => {
      const { data } = await supabase.rpc('icone_disegni', { quali, solo_ritratto: soloRitratto })
      if (!vivo) return
      if (data) setDisegni((v) => ({ ...v, ...Object.fromEntries((data as Disegni[]).map((d) => [d.id, d])) }))
      else t = window.setTimeout(carica, 3_000)
    }
    carica()
    return () => { vivo = false; clearTimeout(t) }
  }, [a, b, soloRitratto])
  return disegni
}

/** Il proprio voto: si vede subito, si può cambiare finché c'è tempo, e una ricarica non lo perde. */
export function useVoto(scontro: Scontro | null) {
  const [voto, setVoto] = useState<{ scontro: number; scelta: 1 | 2; stato: 'invio' | 'ok' } | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const id = scontro?.id
  const ultimo = useRef(0)
  useEffect(() => {
    setErrore(null)
    if (id === undefined) return
    supabase.rpc('icone_mio_voto', { scontro: id }).then(({ data }) => {
      if (data) setVoto((v) => (v?.scontro === id ? v : { scontro: id, scelta: data as 1 | 2, stato: 'ok' }))
    })
  }, [id])
  const vota = async (scelta: 1 | 2) => {
    if (id === undefined) return
    const mio = ++ultimo.current
    setErrore(null)
    setVoto({ scontro: id, scelta, stato: 'invio' })
    for (let prova = 0; prova < 5 && mio === ultimo.current; prova++) {
      const e = await chiama('icone_vota', { scontro: id, scelta })
      if (mio !== ultimo.current) return
      if (!e) return setVoto({ scontro: id, scelta, stato: 'ok' })
      setErrore(e)
      if (e === 'Troppo tardi') return setVoto(null)
      await new Promise((fatto) => setTimeout(fatto, 800))
    }
    if (mio === ultimo.current) setVoto(null)
  }
  return { voto: voto?.scontro === id ? voto : null, vota, errore }
}

export const descrivi = (c: Scontro, quale: 'a' | 'b', serie: number) =>
  c.fase === 'campione' && quale === 'b' ? (serie > 1 ? `In carica, ${serie} vittorie di fila` : 'In carica') : `Sfidante del ${c[quale].anno}`
