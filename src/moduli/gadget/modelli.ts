import { useEffect, useState } from 'react'
import { supabase } from '../../comune/supabase'
import type { Modello } from './scena3d'

// I modelli 3D stanno nel database come le immagini, mai nel repository. Solo per la TV: three pesa e i telefoni non lo scaricano.

type Pronto = { modello: Modello; colore: string; scena: typeof import('./scena3d') }
const presi = new Map<number, Promise<Pronto | null>>()

function prendi(id: number) {
  let p = presi.get(id)
  if (!p) {
    p = Promise.all([import('./scena3d'), supabase.from('gadget_modelli').select('modello, colore').eq('gadget_id', id).maybeSingle()])
      .then(([scena, { data }]) => data && { scena, colore: data.colore as string, modello: scena.leggi(data.modello) })
      .catch(() => null)
    presi.set(id, p)
    // Mancante o lettura fallita: si riprova alla prossima volta.
    p.then((x) => { if (!x) presi.delete(id) })
  }
  return p
}

/** Il modello di un gacha, o null finché non c'è. Chiamarlo prima di mostrare il pezzo serve a scaricarlo in anticipo. */
export function useModello(id: number | null | undefined): Pronto | null {
  const [pronto, setPronto] = useState<{ id: number; dati: Pronto | null } | null>(null)
  useEffect(() => {
    if (!id) return
    let vivo = true
    prendi(id).then((dati) => { if (vivo) setPronto({ id, dati }) })
    return () => { vivo = false }
  }, [id])
  return pronto && pronto.id === id ? pronto.dati : null
}
