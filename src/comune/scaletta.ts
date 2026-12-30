import { useEffect, useState } from 'react'
import { trovaModulo } from '../moduli/elenco'
import { chiama, creaFonte, useFonte } from './diretta'
import { useAdesso } from './orologio'
import { useSerata } from './serata'
import { supabase } from './supabase'

// La catena dell'anno: finita un'attività parte la prossima. Decide il server (`private.scaletta_avanza`), qui la si spinge e la si racconta.

export type Scaletta = { anno: number | null; passi: string[]; passo: number; attiva: boolean; da_sola: boolean; finito_il: string | null; prossimo_il: string | null }

const catena = creaFonte(['scaletta'], async () =>
  (await supabase.from('scaletta').select('anno, passi, passo, attiva, da_sola, finito_il, prossimo_il').eq('id', 1).maybeSingle()).data as Scaletta | null, { ogniMs: 3_000 })

export const comandaScaletta = async (azione: string, valori: Record<string, unknown> = {}) => {
  const errore = await chiama('scaletta_regia', { azione, valori })
  catena.ricarica()
  return errore
}

/** Dopo un comando i tasti cambiano posto: per un attimo stanno fermi, così un doppio tocco non preme quello che arriva sotto il dito. */
const RIPOSO_MS = 700
/** Un comando per volta. "Avanti" dice al server quale passo si stava guardando: se intanto la catena è andata da sola non se ne salta un altro. */
export function useComandoScaletta(c: Pick<Scaletta, 'passo' | 'anno'> | null) {
  const [errore, setErrore] = useState<string | null>(null)
  const [occupato, setOccupato] = useState(false)
  const fai = async (azione: string, valori: Record<string, unknown> = {}) => {
    setOccupato(true)
    setErrore(await comandaScaletta(azione, azione === 'avanti' && c ? { da: c.passo, anno: c.anno } : valori))
    window.setTimeout(() => setOccupato(false), RIPOSO_MS)
  }
  return { fai, errore, occupato }
}

/** @param ogniMs ogni quanto questo schermo chiede al server se è ora di andare avanti: la TV spesso, la regia nel caso la TV taccia. */
export function useScaletta(ogniMs: number) {
  const [s] = useFonte(catena)
  const { serata } = useSerata()
  const ora = useAdesso(500)
  const attiva = !!s?.attiva
  useEffect(() => {
    if (!attiva) return
    const t = window.setInterval(() => { supabase.rpc('scaletta_avanza').then(undefined, () => undefined) }, ogniMs)
    return () => clearInterval(t)
  }, [attiva, ogniMs])
  if (!s || !serata) return null
  // Cambiato modulo a mano, il server se ne accorge al giro dopo: qui si vede subito.
  const viva = s.attiva && s.passi[s.passo - 1] === serata.modulo
  const dopo = s.passi[s.passo]
  return {
    ...s, viva,
    prossimo: dopo ? trovaModulo(dopo) : null,
    /** Secondi alla prossima attività, quando quella in onda è finita e la catena va da sola. */
    tra: viva && s.da_sola && s.prossimo_il ? Math.max(0, Math.ceil((Date.parse(s.prossimo_il) - ora) / 1000)) : null,
  }
}
export type Catena = NonNullable<ReturnType<typeof useScaletta>>
