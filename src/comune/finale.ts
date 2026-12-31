import { ANNI, scattoAnno } from './anniATempo'
import type { Serata } from './tipi'

// Gli stessi tempi di `private.in_finale()`, che nel frattempo tiene ferme catena e domande.
const PRIMA_S = 60
const DOPO_MS = 3 * 60_000
/** Dopo la mezzanotte i primi minuti sono del brindisi: poi la regia riceve il promemoria della cerimonia. */
export const CERIMONIA_MS = 5 * 60_000

/** L'ultimo minuto e i primi tre dell'anno nuovo prendono lo schermo da soli, qualunque modulo sia in onda. */
export function inFinale(serata: Serata, ora: number): boolean {
  if (!serata.finale_attivo) return false
  const differenza = new Date(serata.mezzanotte).getTime() - ora
  return differenza <= PRIMA_S * 1000 && differenza > -DOPO_MS
}

/** Tutto ciò che parte da solo a una certa distanza dalla mezzanotte, nell'ordine in cui succede. `secondi` è negativo prima, positivo dopo.
 * Degli anni a tempo solo il prossimo a scattare: passato quello, la scorciatoia porta al seguente. */
export function eventiATempo(serata: Serata, ora: number): { nome: string; secondi: number }[] {
  const ore = (m: number) => (m % 60 === 0 ? `${m / 60} h` : m > 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m} min`)
  const anno = ANNI.find((a) => scattoAnno(serata, a) > ora) ?? ANNI[0]
  return [
    ...(serata.anni_a_tempo ? [{ nome: `È ora del ${anno}`, secondi: Math.round((scattoAnno(serata, anno) - Date.parse(serata.mezzanotte)) / 1000) }] : []),
    ...[...serata.promemoria_min].sort((a, b) => b - a).map((m) => ({ nome: `Promemoria ${ore(m)}`, secondi: -m * 60 })),
    ...(serata.finale_attivo ? [{ nome: 'Ultimo minuto', secondi: -PRIMA_S }, { nome: 'Ultimi 10 secondi', secondi: -10 }] : []),
    { nome: 'Mezzanotte', secondi: 0 },
    ...(serata.finale_attivo ? [{ nome: 'Fine del brindisi', secondi: DOPO_MS / 1000 }] : []),
    { nome: 'Avviso cerimonia', secondi: CERIMONIA_MS / 1000 },
  ]
}
