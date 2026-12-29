// Tutti i moduli della serata, in un posto solo. Un modulo nuovo aggiunge una riga qui e i suoi schermi
// nei tre registri (src/ospiti/registro.ts, src/regia/registro.ts, src/tv/registro.ts): nessun altro file cambia.
// "musica" dice cosa deve fare il sottofondo mentre il modulo è in onda:
//   sottofondo = suona, scelta in base a serata.anno; muta = tace, perché il modulo ha i suoi suoni (Squizz).
// Fotten è un caso a parte: sottofondo sul tabellone, silenzio durante gli incontri (`useSuona` in fotten/motore.ts).
export type Modulo = { id: string; nome: string; pagina: number; musica: 'sottofondo' | 'muta' }

export const MODULI: Modulo[] = [
  { id: 'attesa', nome: 'Conto alla rovescia', pagina: 100, musica: 'sottofondo' },
  { id: 'tutorial', nome: 'Come funziona', pagina: 120, musica: 'sottofondo' },
  { id: 'anni', nome: 'L\'anno in TV', pagina: 110, musica: 'sottofondo' },
  { id: 'squizz', nome: 'Squizz', pagina: 300, musica: 'muta' },
  { id: 'rota', nome: 'Bucio de culo', pagina: 400, musica: 'sottofondo' },
  { id: 'asta', nome: 'Asta', pagina: 500, musica: 'sottofondo' },
  { id: 'fotten', nome: 'Fotten', pagina: 700, musica: 'sottofondo' },
  { id: 'missioni', nome: 'Missioni', pagina: 600, musica: 'sottofondo' },
  { id: 'tombola', nome: 'Tombola', pagina: 250, musica: 'sottofondo' },
  { id: 'classifica', nome: 'Classifica', pagina: 200, musica: 'sottofondo' },
]

/** Un id sconosciuto (telefono con una versione vecchia) ricade sull'attesa invece di rompere la pagina. */
export const trovaModulo = (id: string | undefined): Modulo => MODULI.find((m) => m.id === id) ?? MODULI[0]
