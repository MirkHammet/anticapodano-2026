export type Profilo = { id: string; nome: string; slug: string; ruolo: 'ospite' | 'staff' }

export type Serata = {
  id: number
  /** Id del modulo in onda (vedi src/moduli/elenco.ts). */
  modulo: string
  mezzanotte: string
  promemoria_min: number[]
  finale_attivo: boolean
  annuncio: string | null
  annuncio_scade_il: string | null
  aggiornato_il: string
}

export type RigaClassifica = { profilo_id: string; nome: string; totale: number; posto: number }
