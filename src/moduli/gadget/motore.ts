import { useEffect, useState } from 'react'
import { supabase } from '../../comune/supabase'
import { creaFonte, useFonte } from '../../comune/diretta'
import { useAdesso } from '../../comune/orologio'
import { useSessione } from '../../comune/sessione'

// Logica dei gacha lato client. Il pezzo lo pesca il server all'apertura: qui si guarda e basta.
// A schermo si chiamano sempre gacha; nel codice e nel database restano `gadget` (il modello) e `palline` (la vincita).

export type Gadget = { id: number; nome: string; etichetta: string; copie: number; copie_oro: number; serie: number | null }
/** `gadget_id` e `oro` sono vuoti finché la pallina è chiusa. */
export type Pallina = {
  id: number; profilo_id: string; gioco: string; motivo: string
  gadget_id: number | null; oro: boolean | null; vinta_il: string; aperta_il: string | null
  /** Vuota = in coda: vinta, ma la regia non l'ha ancora consegnata. */
  consegnata_il: string | null
}
export type Scambio = { id: number; da: string; a: string; da_pallina: number; a_pallina: number }
export type Casella = { gadget: Gadget; normali: number; oro: number; antinatale: boolean }

/** I modelli in palio. */
export const catalogo = creaFonte(['gadget'], async () =>
  (await supabase.from('gadget').select('id, nome, etichetta, copie, copie_oro, serie').order('id')).data as Gadget[] | null, { ogniMs: 20_000 })
const serie = creaFonte(['gadget_serie'], async () =>
  (await supabase.from('gadget_serie').select('id, colore')).data as { id: number; colore: string }[] | null, { ogniMs: 60_000 })
const vincite = creaFonte(['palline'], async () =>
  (await supabase.from('palline').select('id, profilo_id, gioco, motivo, gadget_id, oro, vinta_il, aperta_il, consegnata_il').order('id')).data as Pallina[] | null, { ogniMs: 6_000 })
const proposte = creaFonte(['scambi'], async () =>
  (await supabase.from('scambi').select('id, da, a, da_pallina, a_pallina').eq('stato', 'proposto').order('id')).data as Scambio[] | null, { ogniMs: 10_000 })
const ricarica = () => { vincite.ricarica(); proposte.ricarica() }

export function useGadget() {
  const [gadget] = useFonte(catalogo)
  const [tutte] = useFonte(vincite)
  const [scambi] = useFonte(proposte)
  const [colori] = useFonte(serie)
  const ora = useAdesso(1_000)
  if (!gadget || !tutte || !scambi) return null
  // Una pallina della Ruota esiste già mentre la ruota gira: si vede solo quando si ferma.
  const vinte = tutte.filter((p) => Date.parse(p.vinta_il) <= ora)
  const palline = vinte.filter((p) => p.consegnata_il)
  const pezzo = (id: number | null | undefined): string => {
    const p = palline.find((x) => x.id === id)
    const g = gadget.find((x) => x.id === p?.gadget_id)
    return g ? `${g.etichetta}${p!.oro ? ' FOIL' : ''}` : 'Gacha chiuso'
  }
  /** Il colore della serie, come nella macchina: vale anche per i foil, che si riconoscono solo da aperti. */
  const colore = (modello: number | null | undefined) => colori?.find((c) => c.id === gadget.find((x) => x.id === modello)?.serie)?.colore
  return { gadget, scambi, palline, colore, /** Vinti e non ancora consegnati, dal più vecchio. */ coda: vinte.filter((p) => !p.consegnata_il), pezzo, ricarica }
}
export type Gacha = NonNullable<ReturnType<typeof useGadget>>

/** La raccolta di una persona: una casella per modello, anche vuota. */
export const album = (g: Gacha, chi: string): Casella[] => g.gadget.map((gadget) => {
  const miei = g.palline.filter((p) => p.profilo_id === chi && p.gadget_id === gadget.id)
  return { gadget, normali: miei.filter((p) => !p.oro).length, oro: miei.filter((p) => p.oro).length, antinatale: miei.some((p) => p.gioco === 'antinatale') }
})

/** Palline da aprire e proposte di scambio che aspettano una risposta. */
export function useMieiGadget() {
  const g = useGadget()
  const { profilo } = useSessione()
  if (!g || !profilo) return null
  const mie = g.palline.filter((p) => p.profilo_id === profilo.id)
  return {
    g, io: profilo.id, mie,
    inCoda: g.coda.filter((p) => p.profilo_id === profilo.id).length,
    chiuse: mie.filter((p) => !p.aperta_il),
    aperte: mie.filter((p) => p.aperta_il),
    ricevute: g.scambi.filter((s) => s.a === profilo.id),
    mandate: g.scambi.filter((s) => s.da === profilo.id),
  }
}

/** Immagini dei modelli: "4" è il modello 4, "4f" la sua versione foil. Stanno nel database e si scaricano una volta sola. */
export const chiaveImmagine = (gadget: number | null, oro: boolean | null) => `${gadget}${oro ? 'f' : ''}`
let immagini: Promise<Record<string, string>> | null = null
export function useImmagini(): Record<string, string> {
  const [dati, setDati] = useState<Record<string, string>>({})
  useEffect(() => {
    let vivo = true
    immagini ??= Promise.resolve(supabase.from('gadget_immagini').select('gadget_id, oro, immagine')).then(({ data }) => {
      // Lettura fallita: si riprova alla prossima apertura.
      if (!data?.length) immagini = null
      return Object.fromEntries((data ?? []).map((x) => [chiaveImmagine(x.gadget_id, x.oro), x.immagine]))
    })
    immagini.then((x) => { if (vivo) setDati(x) })
    return () => { vivo = false }
  }, [])
  return dati
}
