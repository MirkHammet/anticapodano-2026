import { useEffect, useState } from 'react'
import { chiama, useDiretta } from './diretta'
import { generaAvatar } from './avatar'
import { supabase } from './supabase'

export type Faccia = { faccia: string; avatar: string | null }

// Le immagini si scaricano una volta sola: la chiave cambia quando cambia la foto o l'avatar.
const scaricate = new Map<string, Faccia>()

/** Facce e avatar di tutti, o solo di chi serve. Null finché non si sa chi ce l'ha. */
export function useFacce(chi?: string): Record<string, Faccia> | null {
  const [date] = useDiretta(['profili'], async () => {
    const { data } = await supabase.from('profili').select('id, faccia_il').not('faccia_il', 'is', null)
    return data as { id: string; faccia_il: string }[] | null
  }, 15_000)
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

const LATO = 384

const immagine = (url: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image()
  i.onload = () => ok(i)
  i.onerror = no
  i.src = url
})

/** Ritaglia la foto al centro, la rimpicciolisce sul telefono, fa l'avatar e salva tutto. Null se è andata, altrimenti il messaggio. */
export async function salvaFaccia(chi: string, file: File): Promise<string | null> {
  const url = URL.createObjectURL(file)
  let faccia: string
  try {
    const i = await immagine(url)
    const lato = Math.min(i.naturalWidth, i.naturalHeight)
    const tela = document.createElement('canvas')
    tela.width = tela.height = LATO
    tela.getContext('2d')!.drawImage(i, (i.naturalWidth - lato) / 2, (i.naturalHeight - lato) / 2, lato, lato, 0, 0, LATO, LATO)
    faccia = tela.toDataURL('image/jpeg', 0.8)
  } catch {
    return 'Questa foto non si apre. Provane un\'altra.'
  } finally {
    URL.revokeObjectURL(url)
  }
  // Se l'avatar non riesce la foto si salva lo stesso: lo rifà la regia.
  const avatar = await immagine(faccia).then(generaAvatar).catch(() => null)
  return chiama('faccia_salva', { chi, foto: faccia, avatar })
}

/** Rifà l'avatar dalla foto già salvata. */
export async function rifaiAvatar(chi: string, faccia: string): Promise<string | null> {
  const avatar = await immagine(faccia).then(generaAvatar).catch(() => null)
  return avatar ? chiama('faccia_salva', { chi, avatar }) : 'L\'avatar non è riuscito'
}
