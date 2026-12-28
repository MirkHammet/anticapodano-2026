import type { ComponentType } from 'react'
import AttesaTv from '../moduli/attesa/Tv'
import Classifica from '../moduli/classifica/Tv'
import Anni from '../moduli/anni/Tv'
import Squizz from '../moduli/squizz/Tv'
import Icone from '../moduli/icone/Tv'
import Rota from '../moduli/rota/Tv'
import Asta from '../moduli/asta/Tv'
import Missioni from '../moduli/missioni/Tv'
import PreparaSquizz from '../moduli/squizz/PreparaTv'

// Schermo della TV per ogni modulo.
export const SCHERMI_TV: Record<string, ComponentType> = {
  attesa: AttesaTv,
  classifica: Classifica,
  anni: Anni,
  squizz: Squizz,
  icone: Icone,
  rota: Rota,
  asta: Asta,
  missioni: Missioni,
}

// Chi disegna da sé tutto lo schermo. Gli altri stanno dentro la pagina di Televideo.
export const SCHERMI_PROPRI = new Set(['attesa', 'classifica', 'squizz', 'missioni', 'anni', 'icone', 'asta'])

// Cose da preparare sul Mac prima di premere "Accendi la TV".
export const PREPARATIVI_TV: ComponentType[] = [PreparaSquizz]
