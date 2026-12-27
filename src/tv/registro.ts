import type { ComponentType } from 'react'
import AttesaTv from '../moduli/attesa/Tv'
import Classifica from '../moduli/classifica/Classifica'
import Squizz from '../moduli/squizz/Tv'
import Rota from '../moduli/rota/Tv'
import Asta from '../moduli/asta/Tv'
import Missioni from '../moduli/missioni/Tv'
import PreparaSquizz from '../moduli/squizz/PreparaTv'

// Schermo della TV per ogni modulo.
export const SCHERMI_TV: Record<string, ComponentType> = {
  attesa: AttesaTv,
  classifica: Classifica,
  squizz: Squizz,
  rota: Rota,
  asta: Asta,
  missioni: Missioni,
}

// Cose da preparare sul Mac prima di premere "Accendi la TV".
export const PREPARATIVI_TV: ComponentType[] = [PreparaSquizz]
