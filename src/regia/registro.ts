import type { ComponentType } from 'react'
import Squizz from '../moduli/squizz/Regia'
import Rota from '../moduli/rota/Regia'
import Asta from '../moduli/asta/Regia'
import Missioni from '../moduli/missioni/Regia'

// Comandi di regia per ogni modulo: ognuno ha la sua scheda, sempre raggiungibile. Mirko gioca e tiene la regia:
// questi pannelli non devono mai mostrare domande in arrivo, risposte, titoli dei brani o missioni segrete.
export const PANNELLI_REGIA: Record<string, ComponentType> = {
  squizz: Squizz,
  rota: Rota,
  asta: Asta,
  missioni: Missioni,
}
