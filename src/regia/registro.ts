import type { ComponentType } from 'react'
import Anni from '../moduli/anni/Regia'
import Squizz from '../moduli/squizz/Regia'
import Rota from '../moduli/rota/Regia'
import Asta from '../moduli/asta/Regia'
import Fotten from '../moduli/fotten/Regia'
import Missioni from '../moduli/missioni/Regia'
import Tombola from '../moduli/tombola/Regia'
import Tutorial from '../moduli/tutorial/Regia'

// Comandi di regia per ogni modulo: ognuno ha la sua scheda, sempre raggiungibile. Mirko gioca e tiene la regia:
// questi pannelli non devono mai mostrare domande in arrivo, risposte, titoli dei brani o missioni segrete.
export const PANNELLI_REGIA: Record<string, ComponentType> = {
  anni: Anni,
  squizz: Squizz,
  rota: Rota,
  asta: Asta,
  fotten: Fotten,
  missioni: Missioni,
  tombola: Tombola,
  tutorial: Tutorial,
}
