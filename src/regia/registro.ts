import type { ComponentType } from 'react'
import Squizz from '../moduli/squizz/Regia'

// Comandi di regia per ogni modulo, mostrati quando la regia lo apre. Mirko gioca e tiene la regia:
// questi pannelli non devono mai mostrare domande in arrivo, risposte o titoli dei brani.
export const PANNELLI_REGIA: Record<string, ComponentType> = {
  squizz: Squizz,
}
