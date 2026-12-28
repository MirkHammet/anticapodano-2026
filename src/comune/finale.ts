import type { Serata } from './tipi'

const PRIMA_S = 60
const DOPO_MS = 3 * 60_000

/** L'ultimo minuto e i primi tre dell'anno nuovo prendono lo schermo da soli, qualunque modulo sia in onda. */
export function inFinale(serata: Serata, ora: number): boolean {
  if (!serata.finale_attivo) return false
  const differenza = new Date(serata.mezzanotte).getTime() - ora
  return differenza <= PRIMA_S * 1000 && differenza > -DOPO_MS
}
