// I testi di "Come funziona", scritti da Mirko: si usano così come sono. Quante pagine sono lo sa anche il server (`tutorial_stato.pagina`, da 1 a 8).

export const PAGINE: { titolo: string; righe: string[] }[] = [
  {
    titolo: 'PAGINA 1: l\'app sul telefono',
    righe: [
      'Apri il link sul telefono.',
      'In basso trovi Start.',
      'Trovi tutto anche sul Desktop.',
      'Il gioco parte da solo.',
      'Carica una tua foto.',
      'Diventa il tuo avatar.',
    ],
  },
  {
    titolo: 'PAGINA 2: punti, lire, classifica',
    righe: [
      'I punti fanno la classifica.',
      'I primi tre vincono più gacha, anche foil.',
      'Le lire si spendono all\'asta.',
      'E per comprare le missioni.',
      'Si parte con 100.000 lire.',
      'Le lire si vincono giocando.',
    ],
  },
  {
    titolo: 'PAGINA 3: gli anni e lo Squizz',
    righe: [
      'La TV mostra gli anni \'90.',
      'Poi parte lo Squizz.',
      'Rispondi dal telefono.',
      'Chi è veloce prende di più.',
      'A fine anno, punti ai primi.',
      'Chi vince l\'anno prende 20.000 lire.',
      'Categorie: Ogay, musica, cultura.',
      'I videogiochi non danno punti.',
      'A ogni cambio anno, un gacha al primo in classifica.',
      'A fine serata, un gacha al re di ogni categoria.',
    ],
  },
  {
    titolo: 'PAGINA 4: Ruota e asta',
    righe: [
      'Tira la leva dalla Ruota.',
      'Vinci o perdi punti e lire.',
      'Al massimo 2 gacha dalla Ruota.',
      'Nell\'asta rilancia dal telefono.',
      'Ogni offerta fa ripartire il tempo.',
    ],
  },
  {
    titolo: 'PAGINA 5: i gacha',
    righe: [
      'Sono pezzi stampati in 3D.',
      'Alcuni sono foil, dorati e rari.',
      'La regia dà il via.',
      'Apri il gacha sul telefono.',
      'È tutta fortuna.',
      'Scambia i doppioni dall\'album.',
      'Puoi anche regalarli.',
    ],
  },
  {
    titolo: 'PAGINA 6: missioni segrete',
    righe: [
      'Hai una missione segreta.',
      'Falla senza farti scoprire.',
      'Dillo sul telefono e scegli un testimone.',
      'Riuscita: 5 punti.',
      'La prima riuscita vale un gacha.',
      'Puoi sgamare gli altri.',
      'Indovini: 2 punti.',
      'Sbagli: ne perdi.',
      'Hai 2 tentativi in tutta la sera.',
    ],
  },
  {
    titolo: 'PAGINA 7: tombola segreta',
    righe: [
      'Hai una cartella di 15 cose.',
      'Segnala dal telefono.',
      'La regia conferma.',
      'Ambo, terno, quaterna, cinquina, tombola valgono lire.',
      'Chi ci arriva dopo il primo prende metà.',
      'Al tuo primo terno c\'è un gacha.',
    ],
  },
  {
    titolo: 'PAGINA 8: torneo di Fotten',
    righe: [
      'Picchiaduro, al meglio dei tre round.',
      'Si gioca col controller vero.',
      'Premi "Sono pronto" sul telefono.',
      'Vittoria 2-0: 5 punti.',
      'Vittoria 2-1: 4 punti.',
      'Pareggio: 2 punti.',
      'Il 2-0 vale anche 10.000 lire.',
      'Chi vince il torneo: 10 punti.',
      'Un gacha alla tua prima vittoria.',
      'Chi vince il torneo ha un altro gacha.',
    ],
  },
]
