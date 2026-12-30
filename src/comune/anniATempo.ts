import { creaFonte, useFonte } from './diretta'
import { useAdesso } from './orologio'
import { useSerata } from './serata'
import { supabase } from './supabase'
import type { Serata } from './tipi'

// Un anno ogni mezz'ora: dall'ora di partenza, a ogni scatto è ora dell'anno dopo. Qui si dice solo che è ora: l'anno cambia quando la regia conferma (`private.anno_regia`).

export const ANNI = Array.from({ length: 12 }, (_, i) => 1989 + i)
/** Lo stesso passo di `private.anno_scatta()`. */
const PASSO_MS = 30 * 60_000

/** Quando è ora di quell'anno, sull'ora della festa. */
export const scattoAnno = (serata: Serata, anno: number) => Date.parse(serata.anni_da) + (anno - ANNI[0]) * PASSO_MS

const confermati = creaFonte(['anni_confermati'], async () =>
  (await supabase.from('anni_confermati').select('anno').order('anno')).data?.map((r) => r.anno as number) ?? null)
export const ricaricaAnni = () => confermati.ricarica()

/** Solo per TV e regia. Null finché non si sa. `coda`: gli anni di cui è scattata l'ora e che la regia non ha ancora fatto partire, dal primo da giocare. */
export function useAnniATempo(): { fatti: number[]; coda: number[] } | null {
  const [fatti] = useFonte(confermati)
  const { serata } = useSerata()
  const ora = useAdesso(500)
  if (!fatti || !serata) return null
  return { fatti, coda: serata.anni_a_tempo ? ANNI.filter((a) => ora >= scattoAnno(serata, a) && !fatti.includes(a)) : [] }
}
