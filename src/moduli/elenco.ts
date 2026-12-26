// Tutti i moduli della serata, in un posto solo. Un modulo nuovo aggiunge una riga qui e i suoi schermi
// nei tre registri (src/ospiti/registro.ts, src/regia/registro.ts, src/tv/registro.ts): nessun altro file cambia.
export type Modulo = { id: string; nome: string; pagina: number }

export const MODULI: Modulo[] = [
  { id: 'attesa', nome: 'Conto alla rovescia', pagina: 100 },
  { id: 'classifica', nome: 'Classifica', pagina: 200 },
]

/** Un id sconosciuto (telefono con una versione vecchia) ricade sull'attesa invece di rompere la pagina. */
export const trovaModulo = (id: string | undefined): Modulo => MODULI.find((m) => m.id === id) ?? MODULI[0]
