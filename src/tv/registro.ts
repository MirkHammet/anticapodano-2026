import type { ComponentType } from 'react'
import AttesaTv from '../moduli/attesa/Tv'
import Classifica from '../moduli/classifica/Tv'
import Anni from '../moduli/anni/Tv'
import Squizz from '../moduli/squizz/Tv'
import Rota from '../moduli/rota/Tv'
import Asta from '../moduli/asta/Tv'
import Fotten from '../moduli/fotten/Tv'
import Missioni from '../moduli/missioni/Tv'
import Tombola from '../moduli/tombola/Tv'
import Tutorial from '../moduli/tutorial/Tv'
import PreparaSquizz from '../moduli/squizz/PreparaTv'

// Schermo della TV per ogni modulo: ognuno disegna tutto da sé, sopra <Palco>.
export const SCHERMI_TV: Record<string, ComponentType> = {
  attesa: AttesaTv,
  classifica: Classifica,
  anni: Anni,
  squizz: Squizz,
  rota: Rota,
  asta: Asta,
  fotten: Fotten,
  missioni: Missioni,
  tombola: Tombola,
  tutorial: Tutorial,
}

// Cose da preparare sul Mac prima di premere "Accendi la TV".
export const PREPARATIVI_TV: ComponentType[] = [PreparaSquizz]
