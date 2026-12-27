import { supabase } from '../../comune/supabase'
import { useDiretta } from '../../comune/diretta'
import { useAdesso } from '../../comune/orologio'
import { useSessione } from '../../comune/sessione'

// Logica dei gadget lato client. Il pezzo lo pesca il server all'apertura della pallina: qui si guarda e basta.

export type Gadget = { id: number; nome: string; etichetta: string; copie: number; copie_oro: number }
/** `gadget_id` e `oro` sono vuoti finché la pallina è chiusa. */
export type Pallina = {
  id: number; profilo_id: string; gioco: string; motivo: string
  gadget_id: number | null; oro: boolean | null; vinta_il: string; aperta_il: string | null
}
export type Scambio = { id: number; da: string; a: string; da_pallina: number; a_pallina: number }
export type Casella = { gadget: Gadget; normali: number; oro: number }

export function useGadget() {
  const [dati, ricarica] = useDiretta(['gadget', 'palline', 'scambi'], async () => {
    const [g, p, s] = await Promise.all([
      supabase.from('gadget').select('id, nome, etichetta, copie, copie_oro').order('id'),
      supabase.from('palline').select('id, profilo_id, gioco, motivo, gadget_id, oro, vinta_il, aperta_il').order('id'),
      supabase.from('scambi').select('id, da, a, da_pallina, a_pallina').eq('stato', 'proposto').order('id'),
    ])
    if (!g.data || !p.data || !s.data) return null
    return { gadget: g.data as Gadget[], palline: p.data as Pallina[], scambi: s.data as Scambio[] }
  }, 8_000)
  const ora = useAdesso(1_000)
  if (!dati) return null
  // Una pallina della Sacra Rota esiste già mentre la ruota gira: si vede solo quando si ferma.
  const palline = dati.palline.filter((p) => Date.parse(p.vinta_il) <= ora)
  const pezzo = (id: number | null | undefined): string => {
    const p = palline.find((x) => x.id === id)
    const g = dati.gadget.find((x) => x.id === p?.gadget_id)
    return g ? `${g.etichetta}${p!.oro ? ' ORO' : ''}` : 'Pallina chiusa'
  }
  return { ...dati, palline, pezzo, ricarica }
}
export type Gacha = NonNullable<ReturnType<typeof useGadget>>

/** La raccolta di una persona: una casella per modello, anche vuota. */
export const album = (g: Gacha, chi: string): Casella[] => g.gadget.map((gadget) => {
  const miei = g.palline.filter((p) => p.profilo_id === chi && p.gadget_id === gadget.id)
  return { gadget, normali: miei.filter((p) => !p.oro).length, oro: miei.filter((p) => p.oro).length }
})

/** Palline da aprire e proposte di scambio che aspettano una risposta. */
export function useMieiGadget() {
  const g = useGadget()
  const { profilo } = useSessione()
  if (!g || !profilo) return null
  const mie = g.palline.filter((p) => p.profilo_id === profilo.id)
  return {
    g, io: profilo.id, mie,
    chiuse: mie.filter((p) => !p.aperta_il),
    aperte: mie.filter((p) => p.aperta_il),
    ricevute: g.scambi.filter((s) => s.a === profilo.id),
    mandate: g.scambi.filter((s) => s.da === profilo.id),
  }
}
