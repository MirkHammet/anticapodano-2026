import { useEffect, useState } from 'react'
import { chiama, creaFonte, useFonte } from './diretta'
import { supabase } from './supabase'

export type Faccia = { faccia: string; avatar: string | null }

// Le immagini si scaricano una volta sola: la chiave cambia quando cambia la foto o l'avatar.
const scaricate = new Map<string, Faccia>()

const chiLHa = creaFonte(['profili'], async () => {
  const { data } = await supabase.from('profili').select('id, faccia_il').not('faccia_il', 'is', null)
  return data as { id: string; faccia_il: string }[] | null
}, { ogniMs: 12_000 })

const donne = creaFonte(['profili'], async () => {
  const { data } = await supabase.from('profili').select('id').is('donna', true)
  return data && new Set((data as { id: string }[]).map((p) => p.id))
}, { ogniMs: 30_000 })
export const rileggiDonne = () => donne.ricarica()
/** Chi ha l'avatar da donna. Null finché non si sa, o se manca la migrazione. */
export const useDonne = () => useFonte(donne)[0]

/** Dopo aver salvato una foto o un avatar da qui. */
export const rileggiFacce = () => chiLHa.ricarica()

/** Facce e avatar di tutti, o solo di chi serve. Null finché non si sa chi ce l'ha. */
export function useFacce(chi?: string): Record<string, Faccia> | null {
  const [date] = useFonte(chiLHa)
  const [, ridisegna] = useState(0)
  const voluti = date?.filter((d) => !chi || d.id === chi)
  const mancano = (voluti ?? []).filter((d) => !scaricate.has(d.id + d.faccia_il)).map((d) => d.id).join()
  useEffect(() => {
    if (!mancano || !date) return
    let vivo = true
    supabase.from('facce').select('profilo_id, faccia, avatar').in('profilo_id', mancano.split(',')).then(({ data }) => {
      for (const f of data ?? []) scaricate.set(f.profilo_id + date.find((d) => d.id === f.profilo_id)?.faccia_il, { faccia: f.faccia, avatar: f.avatar })
      if (vivo && data) ridisegna((n) => n + 1)
    })
    return () => { vivo = false }
  }, [mancano, date])
  return voluti ? Object.fromEntries(voluti.flatMap((d) => { const f = scaricate.get(d.id + d.faccia_il); return f ? [[d.id, f]] : [] })) : null
}

const LATO = 640
/** Il server rifiuta foto oltre i 150.000 caratteri. */
const MASSIMO = 145_000

export const immagine = (url: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image()
  i.onload = () => ok(i)
  i.onerror = no
  i.src = url
})

/**
 * Rimpicciolisce la foto sul telefono e la salva, intera: per l'avatar serve anche la fronte.
 * L'avatar lo fa poi la TV (o la regia), così i telefoni in rete mobile non scaricano i modelli. Null se è andata, altrimenti il messaggio.
 */
export async function salvaFaccia(chi: string, file: Blob): Promise<string | null> {
  const url = URL.createObjectURL(file)
  let faccia = ''
  try {
    const i = await immagine(url)
    const scala = Math.min(1, LATO / Math.max(i.naturalWidth, i.naturalHeight))
    const tela = document.createElement('canvas')
    tela.width = Math.round(i.naturalWidth * scala)
    tela.height = Math.round(i.naturalHeight * scala)
    tela.getContext('2d')!.drawImage(i, 0, 0, tela.width, tela.height)
    for (let q = 0.85; q > 0.2 && (!faccia || faccia.length > MASSIMO); q -= 0.1) faccia = tela.toDataURL('image/jpeg', q)
  } catch {
    return 'Questa foto non si apre. Provane un\'altra.'
  } finally {
    URL.revokeObjectURL(url)
  }
  const errore = await chiama('faccia_salva', { chi, foto: faccia })
  rileggiFacce()
  return errore
}
