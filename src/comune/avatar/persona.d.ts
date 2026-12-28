import type { Ovale } from './index'

export type Scheda = { readonly mask: boolean; readonly yaw: number }
export function daCartella(url: string): void
/** Null se il volto non si trova e manca l'ovale. */
export function scheda(foto: HTMLImageElement, opzioni?: { ovale?: Ovale }): Promise<Scheda | null>
export function ritratto(scheda: Scheda, sfondo: string, bordo: string): HTMLCanvasElement
export function guardia(scheda: Scheda, maglia: [number, number, number]): HTMLCanvasElement
