import { useEffect, useState } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, creaFonte, useFonte } from '../../comune/diretta'
import { adesso, useAdesso } from '../../comune/orologio'

export type Pagina = { ordine: number; tipo: string; data: string | null; titolo: string; testo: string; immagine: string | null }
export type StatoAnni = { anno: number | null; pagina: number; inizia_il: string; pausa: boolean; durata_s: number }

export type Vista = { anno: number; pagina: Pagina; quante: number; righe: Pagina[]; stato: StatoAnni }

/** Tre aspetti si alternano: 1990 Televideo, 1991 enciclopedia, 1992 videogioco, poi da capo. Il 1989, l'anno zero, è un'avventura grafica. */
export const stileAnno = (anno: number) => (anno < 1990 ? 'avventura' : (['televideo', 'enciclopedia', 'videogioco'] as const)[(anno - 1990) % 3])
/** L'apertura è una riga sola: dura meno delle altre pagine. */
export const APERTURA_S = 7

export const comandaAnni = (azione: string, valori: Record<string, unknown> = {}) => chiama('anni_regia', { azione, valori })

/** Secondi che mancano, durante l'apertura, alla prima pagina. */
export function useConta(stato: StatoAnni) {
  const quanti = () => Math.max(0, Math.ceil((Date.parse(stato.inizia_il) + APERTURA_S * 1000 - adesso()) / 1000))
  const [s, setS] = useState(quanti)
  useEffect(() => {
    const t = window.setInterval(() => setS(quanti()), 100)
    return () => clearInterval(t)
  })
  return s
}

const presentazione = creaFonte(['anni_stato'], async () => (await supabase.from('anni_stato').select('*').eq('id', 1).maybeSingle()).data as StatoAnni | null)

/** @param guida solo la TV: a tempo scaduto passa alla pagina dopo. */
export function useAnni(guida = false) {
  const ora = useAdesso(500)
  const [stato, ricarica] = useFonte(presentazione)
  const [pagine, setPagine] = useState<{ anno: number; righe: Pagina[] } | null>(null)
  const anno = stato?.anno ?? null
  // Le immagini pesano: si scaricano una volta per anno, e si riprova finché non arrivano.
  useEffect(() => {
    if (anno === null) return
    let vivo = true
    let t: number | undefined
    const carica = async () => {
      const { data } = await supabase.rpc('anni_pagine', { quale: anno })
      if (!vivo) return
      if (data) setPagine({ anno, righe: data as Pagina[] })
      else t = window.setTimeout(carica, 3_000)
    }
    carica()
    return () => { vivo = false; clearTimeout(t) }
  }, [anno])

  const righe = stato && pagine?.anno === stato.anno ? pagine.righe : []
  const i = righe.findIndex((p) => p.ordine === stato?.pagina)
  const pagina = righe[i] ?? null
  const dopo = righe[i + 1] ?? null
  const prima = righe[i - 1] ?? null
  const durata = pagina?.ordine === 0 ? APERTURA_S : stato?.durata_s ?? 0
  const scaduta = !!stato && !!pagina && !!dopo && !stato.pausa && ora > Date.parse(stato.inizia_il) + durata * 1000
  const da = pagina?.ordine
  const a = dopo?.ordine
  useEffect(() => {
    if (!guida || !scaduta) return
    const vai = () => { comandaAnni('vai', { da, a, anno, auto: true }).then(ricarica) }
    vai()
    const t = window.setInterval(vai, 3_000)
    return () => clearInterval(t)
  }, [guida, scaduta, da, a, anno, ricarica])
  const vai = async (altra: Pagina | null) => { const e = altra && await comandaAnni('vai', { da, a: altra.ordine, anno }); ricarica(); return e }
  return { stato, pagina, prima, dopo, vai, ricarica, numero: i, quante: righe.filter((p) => p.ordine > 0).length, righe }
}
