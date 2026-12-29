import type { ComponentType } from 'react'
import Classifica from '../moduli/classifica/Classifica'
import Anni from '../moduli/anni/Ospite'
import Squizz from '../moduli/squizz/Ospite'
import Icone from '../moduli/icone/Ospite'
import Rota from '../moduli/rota/Ospite'
import Asta from '../moduli/asta/Ospite'
import Fotten from '../moduli/fotten/Ospite'
import Missioni from '../moduli/missioni/Ospite'
import Tombola from '../moduli/tombola/Ospite'

// Schermo del telefono per ogni modulo. Chi non è in elenco mostra la pagina iniziale.
export const SCHERMI_OSPITE: Record<string, ComponentType> = {
  classifica: Classifica,
  anni: Anni,
  squizz: Squizz,
  icone: Icone,
  rota: Rota,
  asta: Asta,
  fotten: Fotten,
  missioni: Missioni,
  tombola: Tombola,
}
