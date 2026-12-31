import type { Ovale } from './index'

export type Scheda = { readonly yaw: number }
export function daCartella(url: string): void
/** Null se il volto non si trova e manca l'ovale. */
export function scheda(
  foto: HTMLImageElement,
  opzioni?: { ovale?: Ovale; teschio?: boolean; occhiali?: [number, number, number] | null; donna?: boolean },
): Promise<Scheda | null>
export function ritratto(scheda: Scheda, sfondo: string, bordo: string, seme?: number): HTMLCanvasElement
/** Il personaggio 3D come testo, per `src/comune/figura/`. */
export function modello(scheda: Scheda, seme: number): string
export function guardia(scheda: Scheda, maglia: [number, number, number]): HTMLCanvasElement
