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
  /** Quando la TV ha fatto vedere cosa è uscito. */
  vista_il: string | null
}
/** Senza `a_pallina` è un regalo: niente in cambio. */
export type Scambio = { id: number; da: string; a: string; da_pallina: number; a_pallina: number | null }
export type Serie = { id: number; nome: string; colore: string }
export type Casella = { gadget: Gadget; normali: number; oro: number; antinatale: boolean }

/** I modelli in palio. */
export const catalogo = creaFonte(['gadget'], async () =>
  (await supabase.from('gadget').select('id, nome, etichetta, copie, copie_oro, serie').order('id')).data as Gadget[] | null, { ogniMs: 20_000 })
const serie = creaFonte(['gadget_serie'], async () =>
  (await supabase.from('gadget_serie').select('id, nome, colore').order('id')).data as Serie[] | null, { ogniMs: 60_000 })
const vincite = creaFonte(['palline'], async () =>
  (await supabase.from('palline').select('id, profilo_id, gioco, motivo, gadget_id, oro, vinta_il, aperta_il, consegnata_il, vista_il').order('id')).data as Pallina[] | null, { ogniMs: 6_000 })
const proposte = creaFonte(['scambi'], async () =>
  (await supabase.from('scambi').select('id, da, a, da_pallina, a_pallina').eq('stato', 'proposto').order('id')).data as Scambio[] | null, { ogniMs: 10_000 })
/** Gli scambi conclusi, dal primo all'ultimo: dicono da chi è arrivato un pezzo. */
const conclusi = creaFonte(['scambi'], async () =>
  (await supabase.from('scambi').select('id, da, a, da_pallina, a_pallina').eq('stato', 'fatto').order('id')).data as Scambio[] | null, { ogniMs: 20_000 })
const ricarica = () => { vincite.ricarica(); proposte.ricarica(); conclusi.ricarica() }

/** Il pezzo si scopre prima in TV: gli altri schermi aspettano che l'abbia mostrato, ma non più di così. Se la TV tace o ha altro in onda, nessuno resta bloccato. */
const ASPETTA_TV_MS = 25_000
const coperta = (p: Pallina, ora: number) => !!p.aperta_il && !p.vista_il && !['antinatale', 'asta'].includes(p.gioco) && ora - Date.parse(p.aperta_il) < ASPETTA_TV_MS

export function useGadget() {
  const [gadget] = useFonte(catalogo)
  const [tutte] = useFonte(vincite)
  const [scambi] = useFonte(proposte)
  const [fatti] = useFonte(conclusi)
  const [colori] = useFonte(serie)
  const ora = useAdesso(1_000)
  if (!gadget || !tutte || !scambi) return null
  // Una pallina della Ruota esiste già mentre la ruota gira: si vede solo quando si ferma.
  const vinte = tutte.filter((p) => Date.parse(p.vinta_il) <= ora)
  const consegnate = vinte.filter((p) => p.consegnata_il)
  // Finché la TV non l'ha mostrata, per tutti è ancora chiusa.
  const palline = consegnate.map((p) => coperta(p, ora) ? { ...p, gadget_id: null, oro: null, aperta_il: null } : p)
  const pezzo = (id: number | null | undefined): string => {
    const p = palline.find((x) => x.id === id)
    const g = gadget.find((x) => x.id === p?.gadget_id)
    return g ? `${g.etichetta}${p!.oro ? ' FOIL' : ''}` : 'Gacha chiuso'
  }
  /** Il colore della serie, come nella macchina: vale anche per i foil, che si riconoscono solo da aperti. */
  const colore = (modello: number | null | undefined) => colori?.find((c) => c.id === gadget.find((x) => x.id === modello)?.serie)?.colore
  /** Chi l'ha dato, in scambio o in regalo, a chi ce l'ha adesso, se è arrivato così. */
  const avutoDa = (p: Pallina): { chi: string; come: string } | null => {
    const s = fatti?.filter((x) => x.da_pallina === p.id || x.a_pallina === p.id).at(-1)
    if (!s) return null
    const [diede, ebbe] = s.da_pallina === p.id ? [s.da, s.a] : [s.a, s.da]
    return ebbe === p.profilo_id ? { chi: diede, come: s.a_pallina === null ? 'in regalo' : 'in scambio' } : null
  }
  return { gadget, scambi, palline, /** Com'è davvero: solo per la TV, che scopre i pezzi. */ consegnate, colore, serie: colori ?? [], avutoDa, /** Vinti e non ancora consegnati, dal più vecchio. */ coda: vinte.filter((p) => !p.consegnata_il), pezzo, ricarica }
}
export type Gacha = NonNullable<ReturnType<typeof useGadget>>

/**
 * Quanti pezzi restano nella macchina, per modello: stampati meno usciti. Quelli dell'Antinatale non venivano da qui.
 * `chiusi` = già vinti ma non aperti: pescheranno tra questi.
 */
export function rimasti(g: Gacha) {
  const vinti = [...g.palline, ...g.coda].filter((p) => p.gioco !== 'antinatale')
  const usciti = (id: number, oro: boolean) => vinti.filter((p) => p.gadget_id === id && !!p.oro === oro).length
  const modelli = g.gadget.map((x) => ({ gadget: x, normali: x.copie - usciti(x.id, false), foil: x.copie_oro - usciti(x.id, true) }))
  const somma = (chi: typeof modelli) => ({ modelli: chi, restano: chi.reduce((s, x) => s + x.normali + x.foil, 0), copie: chi.reduce((s, x) => s + x.gadget.copie + x.gadget.copie_oro, 0) })
  const senza = modelli.filter((x) => !g.serie.some((s) => s.id === x.gadget.serie))
  return {
    ...somma(modelli), chiusi: vinti.filter((p) => !p.gadget_id).length,
    serie: [...g.serie.map((s) => ({ ...s, ...somma(modelli.filter((x) => x.gadget.serie === s.id)) })), { id: 0, nome: 'Altri', colore: '#808080', ...somma(senza) }].filter((s) => s.modelli.length),
  }
}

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
    chiuse: g.consegnate.filter((p) => p.profilo_id === profilo.id && !p.aperta_il),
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
