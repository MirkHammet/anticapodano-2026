import { useEffect, useRef } from 'react'
import type catalogo from '../tv/suoni/catalogo.json'

// Come i giochi chiedono un suono. Lo fa davvero solo la TV (src/tv/audio.ts): i telefoni e la regia usano gli stessi pezzi e restano muti.

export type Effetto = keyof typeof catalogo.effetti
export type Fonico = {
  effetto: (nome: Effetto) => void
  /** Finché non si chiama la funzione che torna: `tutto` = né soundtrack né effetti, `colonna` = solo gli effetti. */
  silenzio: (cosa: 'tutto' | 'colonna') => () => void
}
let fonico: Fonico | null = null
export const assumi = (f: Fonico) => { fonico = f }

export const effetto = (nome: Effetto) => fonico?.effetto(nome)
/** Per chi ha un audio suo che non va coperto. */
export const silenzio: Fonico['silenzio'] = (cosa) => fonico?.silenzio(cosa) ?? (() => undefined)

/**
 * Suona quando `cosa` diventa qualcosa di nuovo. Ciò che c'era già aprendo la pagina resta muto, e così ciò che va via e torna uguale.
 * undefined = non si sa ancora; null = adesso niente.
 */
export function useEffetto(cosa: string | number | null | undefined, quale: Effetto | (() => Effetto | null)) {
  const ultima = useRef<string | number | null | undefined>(undefined)
  const scegli = useRef(quale)
  scegli.current = quale
  useEffect(() => {
    if (cosa === undefined) return
    const prima = ultima.current
    if (cosa === null) { if (prima === undefined) ultima.current = null; return }
    ultima.current = cosa
    if (prima === undefined || prima === cosa) return
    const nome = typeof scegli.current === 'function' ? scegli.current() : scegli.current
    if (nome) effetto(nome)
  }, [cosa])
}
