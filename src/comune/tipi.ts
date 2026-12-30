export type Profilo = { id: string; nome: string; slug: string; ruolo: 'ospite' | 'staff' }

export type Serata = {
  id: number
  /** Id del modulo in onda (vedi src/moduli/elenco.ts). */
  modulo: string
  /** Anno che si sta ripercorrendo (1989 = anno zero), scelto dalla regia. */
  anno: number | null
  mezzanotte: string
  /** Modalità test: materiale finto, risultati buttati allo spegnimento. Si cambia solo con prova_regia(). */
  prova: boolean
  /** Solo in modalità test: millisecondi tra l'ora simulata e quella vera. Si cambia solo con orologio_regia(). */
  ora_scarto_ms: number
  promemoria_min: number[]
  finale_attivo: boolean
  annuncio: string | null
  annuncio_scade_il: string | null
  aggiornato_il: string
}

export type RigaClassifica = { profilo_id: string; nome: string; totale: number; posto: number }
