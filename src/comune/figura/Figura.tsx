import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { creaFonte, useFonte } from '../diretta'
import { supabase } from '../supabase'
import type { Disegno, Modello } from './disegna'
import { posa as calcola, type Posa } from './pose'
import './figura.css'

/** Chi ha il personaggio 3D e di quando è. La TV salva la faccia subito dopo il modello, e `profili` lo dice a tutti. */
const elenco = creaFonte(['profili'], async () => {
  const { data } = await supabase.from('avatar_modelli').select('profilo_id, aggiornato_il')
  return data as { profilo_id: string; aggiornato_il: string }[] | null
}, { ogniMs: 30_000 })
export const rileggiModelli = () => elenco.ricarica()

/** Chi ha già il modello. Null finché non si sa. */
export function useChiHaModello(): Set<string> | null {
  const [d] = useFonte(elenco)
  return d && new Set(d.map((m) => m.profilo_id))
}

// Ogni modello si scarica una volta sola, solo se qualcuno lo guarda.
const scaricati = new Map<string, Promise<Modello | null>>()
const scarica = (chi: string, quando: string) => {
  const chiave = chi + quando
  if (!scaricati.has(chiave)) scaricati.set(chiave, (async () => {
    try {
      const { data } = await supabase.from('avatar_modelli').select('modello').eq('profilo_id', chi).maybeSingle()
      if (data) return JSON.parse(data.modello) as Modello
    } catch { /* sotto: si riproverà */ }
    scaricati.delete(chiave)
    return null
  })())
  return scaricati.get(chiave)!
}

const PASSAGGIO_S = 0.3

type Props = {
  chi: string
  posa?: Posa
  /** Cosa mostrare finché il modello non c'è, o se il telefono non sa disegnarlo. */
  immagine?: string | null
  alt?: string
  busto?: boolean
  /** Verso dove guarda da fermo, in radianti. */
  giro?: number
  /** Si gira col dito. */
  gira?: boolean
  className?: string
}

/** Il personaggio 3D di una persona, in posa. Riempie il suo riquadro. */
export function Figura({ chi, posa = 'riposo', immagine: riserva, alt = '', busto, giro = 0, gira, className = '' }: Props) {
  const [d] = useFonte(elenco)
  const quando = d?.find((m) => m.profilo_id === chi)?.aggiornato_il
  const riquadro = useRef<HTMLSpanElement>(null)
  const [pronta, setPronta] = useState(false)
  const voluta = useRef({ posa, giro, busto })
  voluta.current = { posa, giro, busto }
  const dito = useRef({ da: 0, giro: 0 })

  useEffect(() => {
    if (!quando) return
    let vivo = true
    let disegno: Disegno | null = null
    let giostra = 0
    // Una tela nuova a ogni modello: quella vecchia ha già chiuso il suo motore.
    const c = document.createElement('canvas')
    c.hidden = true
    riquadro.current!.append(c)
    ;(async () => {
      const m = await scarica(chi, quando)
      if (!m || !vivo) return
      const { prepara } = await import('./disegna')
      if (!vivo) return
      disegno = await prepara(c, m)
      if (!vivo) return disegno?.libera()
      if (!disegno) return
      const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches
      let attuale = voluta.current.posa, dal = 0, prima: Float32Array | null = null, ultima: Float32Array | null = null, inizio = 0, scorso = -1
      const passo = (ms: number) => {
        giostra = requestAnimationFrame(passo)
        // trenta disegni al secondo, come i giochi dell'epoca: bastano e la batteria ringrazia
        if (ms - scorso < 30) return
        scorso = ms
        inizio ||= ms
        const t = (ms - inizio) / 1000
        const v = voluta.current
        if (v.posa !== attuale) { attuale = v.posa; dal = t; prima = ultima }
        const k = Math.min(1, (t - dal) / PASSAGGIO_S)
        const p = calcola(attuale, fermo ? 0.2 : t - dal)
        if (prima && k < 1) for (let i = 0; i < p.length; i++) p[i] = prima[i] + (p[i] - prima[i]) * k * k * (3 - 2 * k)
        ultima = p
        // pochi punti, ingranditi: è l'aspetto PS1
        const lato = Math.min(1, 420 / Math.max(1, c.clientHeight))
        const [w, h] = [Math.max(1, Math.round(c.clientWidth * lato)), Math.max(1, Math.round(c.clientHeight * lato))]
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
        disegno!.disegna(p, { giro: v.giro + dito.current.giro, busto: v.busto })
      }
      giostra = requestAnimationFrame(passo)
      c.hidden = false
      setPronta(true)
    })().catch(() => undefined)
    return () => { vivo = false; cancelAnimationFrame(giostra); disegno?.libera(); c.remove(); setPronta(false) }
  }, [chi, quando])

  const trascina = (e: PointerEvent) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (e.buttons) dito.current.giro += (e.clientX - dito.current.da) / 60
    dito.current.da = e.clientX
  }
  return (
    <span ref={riquadro} className={`figura ${className}`} role={pronta && alt ? 'img' : undefined} aria-label={pronta && alt ? alt : undefined} {...(gira && { onPointerDown: trascina, onPointerMove: trascina, style: { touchAction: 'pan-y' } })}>
      {!pronta && riserva && <img src={riserva} alt={alt} draggable={false} />}
    </span>
  )
}
