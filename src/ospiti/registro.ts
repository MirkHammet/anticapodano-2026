import type { ComponentType } from 'react'
import Classifica from '../moduli/classifica/Classifica'

// Schermo del telefono per ogni modulo. Chi non è in elenco mostra la pagina iniziale.
export const SCHERMI_OSPITE: Record<string, ComponentType> = {
  classifica: Classifica,
}
