import type { ComponentType } from 'react'
import Classifica from '../moduli/classifica/Classifica'
import Anni from '../moduli/anni/Ospite'
import Squizz from '../moduli/squizz/Ospite'
import Icone from '../moduli/icone/Ospite'
import Rota from '../moduli/rota/Ospite'
import Asta from '../moduli/asta/Ospite'
import Missioni from '../moduli/missioni/Ospite'

// Schermo del telefono per ogni modulo. Chi non è in elenco mostra la pagina iniziale.
export const SCHERMI_OSPITE: Record<string, ComponentType> = {
  classifica: Classifica,
  anni: Anni,
  squizz: Squizz,
  icone: Icone,
  rota: Rota,
  asta: Asta,
  missioni: Missioni,
}

// Schermi già nella grafica definitiva. Gli altri stanno su fondo nero, in attesa della loro.
export const SCHERMI_FATTI = new Set(['squizz', 'classifica', 'missioni', 'anni', 'icone', 'asta'])
