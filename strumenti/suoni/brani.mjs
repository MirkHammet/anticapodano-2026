// Le colonne sonore delle attività: una per modulo (stesso id di src/moduli/elenco.ts), tutte originali, in stile anni '90. Girano in tondo.
import { brano } from './notazione.mjs'

export const BRANI = {
  // Conto alla rovescia: fusion morbida da pagina 100 del Televideo a notte fonda.
  attesa: () => brano({ bpm: 96, battute: 40, seme: 11, accordi: [
    'Gmaj7', 'A7', 'F#m7', 'Bm7', 'Em7', 'A7', 'Dmaj7', 'D7', 'Gmaj7', 'A7', 'F#m7', 'Bm7', 'Em7', 'A7', 'Dmaj7', 'Dmaj7 D7',
    'Bbmaj7', 'C', 'Am7', 'Dm7', 'Gm7', 'C7', 'Fmaj7', 'A7sus4 A7', 'Gmaj7', 'A7', 'F#m7', 'Bm7', 'Em7', 'A7', 'Dmaj7', 'D7',
    'Gmaj7', 'F#m7', 'Em7', 'A7sus4 A7', 'Gmaj7', 'F#m7', 'Em7', 'A7sus4 D7'] }, (b) => {
    const rhodes = b.traccia('piano elettrico', { programma: 4, volume: 65, pan: 52, riverbero: 50, coro: 40 })
    const tappeto = b.traccia('tappeto', { programma: 89, volume: 60, pan: 74, riverbero: 70 })
    const basso = b.traccia('basso', { programma: 33, volume: 78, riverbero: 10 })
    const chitarra = b.traccia('chitarra', { programma: 27, volume: 70, pan: 92, riverbero: 45, coro: 50, legato: 0.5 })
    const sax = b.traccia('sax', { programma: 64, volume: 72, pan: 60, riverbero: 75 })
    const vibra = b.traccia('vibrafono', { programma: 11, volume: 118, pan: 40, riverbero: 70 })
    const d = b.batteria('batteria', { volume: 109, riverbero: 30 })
    rhodes.ritmo(0, 40, ['x--..x----..x---', '..x---x--.x-----'], { voci: 4, basso: 54, alto: 74, vel: -14 })
    tappeto.tappeto(8, 40, { vel: 62 })
    basso.basso(0, 40, ['1----.1.5---7-8-', '1----.1.8-7-5-a-'], { vel: 88 })
    chitarra.ritmo(8, 40, ['..o...x...o..x..', '..o..x....o...x.'], { voci: 3, basso: 62, alto: 81, vel: -16 })
    d.batti(0, 40, { cassa: ['x......x..x.....', 'x......x..x....o'], bordo: ['....x.......x...'], hat: ['x,o,x,o,x,o,x,o,'] }, { vel: -8 })
    d.batti(8, 40, { ride: ['..x...x...x...x.'], conga2: ['......o..,....o.', '......o.....o.,.'] }, { vel: -24 })
    for (const x of [8, 16, 24, 32]) d.batti(x, x + 1, { splash: 'x...............' }, { vel: -26 })
    for (const x of [7, 15, 23, 31, 39]) d.batti(x, x + 1, { rullante: '..........o.,.x.', timpano3: '............o...', timpano1: '..............o.' }, { vel: -12 })
    const tema = `r:2 b4:2 d5:2 f#5:4 e5:2 d5:4 | c#5:6^ a4:6 r:4 | r:2 a4:2 c#5:2 e5:4 d5:2 c#5:4 | b4:6 f#4:6 r:4 |
      r:2 g4:2 b4:2 d5:4 e5:2 f#5:4 | g5:4 f#5:2 e5:4 c#5:2 e5:4 | f#5:10^ r:2 e5:2 f#5:2 | a5:6 f#5:4 d5:2 c5:4`
    sax.melodia(8, tema, { vel: 86, vibrato: true })
    vibra.melodia(16, `d5:4 f5:4 a5:6 g5:2 | g5:6 e5:6 r:4 | c5:4 e5:4 g5:6 f5:2 | f5:6 d5:6 r:2 d5:2 |
      a#4:3 d5:3 f5:4 g5:2 a5:4 | a#5:4 a5:2 g5:4 e5:2 c5:4 | a5:12 r:4 | g5:4 e5:4 c#5:4 e5:4`, { vel: 84 })
    sax.melodia(24, tema, { vel: 90, vibrato: true })
    vibra.melodia(24, `r:16 | r:8 e5:2 g5:2 a5:2 c#6:2 | r:16 | r:8 f#5:2 a5:2 b5:2 d6:2 | r:16 | r:16 | r:4 a5:2 c#6:2 d6:8 | r:16`, { vel: 66 })
    vibra.melodia(32, `b5:3 a5:3 f#5:2 d5:8 | c#6:3 a5:3 e5:2 c#5:8 | b5:3 g5:3 e5:2 b4:8 | d5:4 e5:4 c#5:4 a4:4 |
      b5:3 a5:3 f#5:2 d5:8 | a5:3 f#5:3 e5:2 c#5:8 | g5:3 e5:3 b4:2 d5:8 | d5:4 e5:4 c5:4 a4:4`, { vel: 80 })
  }),

  // Come funziona: il CD-ROM educativo che ti spiega tutto col sorriso.
  tutorial: () => brano({ bpm: 116, battute: 32, seme: 23, swing: 0.62, accordi: [
    'C6', 'A7', 'Dm7', 'G7', 'C6', 'A7', 'D7', 'G7', 'C6', 'A7', 'Dm7', 'G7', 'C6', 'A7', 'Dm7 G7', 'C6',
    'F', 'F#dim7', 'C/G', 'A7', 'Dm7', 'G7', 'C6', 'C7', 'F', 'F#dim7', 'C/G', 'A7', 'D7', 'D7', 'G7', 'G7'] }, (b) => {
    const marimba = b.traccia('marimba', { programma: 12, volume: 100, pan: 44, riverbero: 45 })
    const pizzico = b.traccia('pizzicato', { programma: 45, volume: 104, pan: 84, riverbero: 50, legato: 0.5 })
    const basso = b.traccia('contrabbasso', { programma: 32, volume: 98, riverbero: 15 })
    const fischio = b.traccia('clarinetto', { programma: 71, volume: 81, pan: 60, riverbero: 55 })
    const campanelli = b.traccia('campanelli', { programma: 9, volume: 91, pan: 30, riverbero: 65 })
    const piano = b.traccia('piano', { programma: 1, volume: 97, pan: 70, riverbero: 35, legato: 0.6 })
    const d = b.batteria('batteria', { programma: 40, volume: 118, riverbero: 30 })
    basso.basso(0, 32, ['1---5---1---5-a-', '1---5---3---5---'], { vel: 90 })
    marimba.arpeggio(0, 32, ['0.2.1.2.3.2.1.2.', '0.2.1.2.3.4.3.2.'], { ottava: 4, vel: 70 })
    piano.ritmo(8, 32, '....x-......x-..', { voci: 3, basso: 57, alto: 74, vel: -14 })
    d.batti(0, 32, { cassa: 'x.......x.......', bordo: '....x.......x...', hat: 'x...x.o.x...x.o.' }, { vel: -10 })
    d.batti(8, 32, { maracas: 'o.x.o.x.o.x.o.x.' }, { vel: -18 })
    for (const x of [7, 15, 23]) d.batti(x, x + 1, { legno1: '........x...x...', legno2: '..........x...x.' })
    const a = `e5:4 g5:2 a5:4 g5:2 e5:4 | c#5:4 e5:2 g5:4 e5:2 c#5:4 | d5:4 f5:2 a5:4 f5:2 d5:4 | b4:4 d5:2 f5:6 r:4 |
      e5:4 g5:2 a5:4 g5:2 c6:4`
    fischio.melodia(0, `${a} | b5:2 a5:2 g5:4 e5:4 r:4 | f#5:4 a5:4 d5:4 f#5:4 | g5:6 r:2 g4:2 a4:2 b4:2 r:2`, { vel: 86, terza: null })
    fischio.melodia(8, `${a} | b5:2 a5:2 g5:4 e5:2 c#5:2 e5:2 g5:2 | f5:4 a5:4 b4:4 d5:4 | c5:6 r:10`, { vel: 90, terza: pizzico })
    campanelli.melodia(8, 'r:16 | r:12 g6:2 a6:2 | r:16 | r:12 d6:2 f6:2 | r:16 | r:12 e6:2 g6:2 | r:16 | c6:2 e6:2 g6:2 c7:2 r:8', { vel: 74 })
    const c = 'a5:4 c6:4 a5:4 f5:4 | a5:4 c6:4 a5:4 f#5:4 | g5:4 e5:2 g5:6 e5:4 | c#5:2 e5:2 g5:4 a5:8'
    pizzico.melodia(16, `${c} | f5:4 e5:4 d5:4 a4:4 | b4:4 d5:4 f5:4 g5:4 | e5:6 c5:6 r:4 | a#4:4 c5:4 e5:4 g5:4`, { vel: 98 })
    fischio.melodia(24, `${c} | f#5:4 e5:2 f#5:6 a5:4 | c6:4 a5:2 f#5:6 d5:4 | g5:4 b5:2 d6:6 b5:4 | g5:4 r:4 g4:2 a4:2 b4:2 d5:2`, { vel: 90, terza: campanelli })
    d.batti(31, 32, { rullante: '........o.o.o.x.' }, { vel: -6 })
  }),

  // L'anno in TV: pianoforte house da spiaggia, con la malinconia di fine estate.
  anni: () => brano({ bpm: 120, battute: 40, seme: 31, accordi: [
    'Am7', 'Fmaj7', 'C', 'G', 'Am7', 'Fmaj7', 'C', 'G', 'Am7', 'Fmaj7', 'C', 'G', 'Am7', 'Fmaj7', 'C', 'G',
    'Dm7', 'G', 'Em7', 'Am7', 'Dm7', 'G', 'C', 'E7', 'Am7', 'Fmaj7', 'C', 'G', 'Am7', 'Fmaj7', 'C', 'G', 'Fmaj7', 'G', 'Em7', 'Am7', 'Fmaj7', 'G', 'Am7', 'G'] }, (b) => {
    const piano = b.traccia('piano', { programma: 1, volume: 95, pan: 54, riverbero: 45, legato: 0.8 })
    const archi = b.traccia('archi', { programma: 50, volume: 56, pan: 76, riverbero: 70 })
    const basso = b.traccia('basso organo', { programma: 38, volume: 105, riverbero: 5, legato: 0.75 })
    const voce = b.traccia('sintetizzatore', { programma: 81, volume: 72, pan: 62, riverbero: 70, coro: 50 })
    const cristallo = b.traccia('cristalli', { programma: 98, volume: 90, pan: 34, riverbero: 80 })
    const coro = b.traccia('coro', { programma: 52, volume: 72, pan: 90, riverbero: 80 })
    const d = b.batteria('batteria', { programma: 24, volume: 118, riverbero: 25 })
    piano.ritmo(0, 8, ['x--x--x---x--x--', 'x--x--x-..x-x---'], { voci: 3, basso: 60, alto: 79, vel: -16 })
    piano.ritmo(8, 40, ['X--x--X-.x-x--X-', 'X--x--X-.xx-X---'], { voci: 4, basso: 57, alto: 79, vel: -10 })
    archi.tappeto(4, 40, { vel: 66, basso: 57, alto: 77 })
    basso.basso(8, 40, ['..1-..1-..1-..8-', '..1-..1-..1-..5-'], { vel: 94 })
    basso.basso(4, 8, '1-------1-----5-', { vel: 78 })
    cristallo.arpeggio(0, 8, '0...3...2...4...', { ottava: 5, vel: 70 })
    cristallo.arpeggio(24, 40, ['0.2.3.2.4.3.2.3.'], { ottava: 5, vel: 52 })
    d.batti(4, 8, { hat: '..x...x...x...x.', maracas: 'o,o,o,o,o,o,o,o,' }, { vel: -20 })
    d.batti(8, 40, { cassa: 'x...x...x...x...', mani: '....x.......x...', aperto: '..x...x...x...x.', hat: 'o,.,o,.,o,.,o,.,' }, { vel: -10 })
    for (const x of [8, 16, 24, 32]) d.batti(x, x + 1, { piatto: 'x...............' }, { vel: -24 })
    for (const x of [15, 23, 31, 39]) d.batti(x, x + 1, { rullante2: '........o.o.oxxX' }, { vel: -14 })
    const tema = `e5:3 e5:3 d5:2 c5:4 d5:4 | c5:6 a4:6 r:4 | g4:2 c5:4 d5:2 e5:4 g5:4 | d5:12 r:4 | e5:3 e5:3 g5:2 a5:4 g5:4 | f5:3 e5:3 c5:2 a4:4 c5:4 | e5:6 d5:2 c5:4 e5:4 | d5:8 b4:4 r:4`
    voce.melodia(8, tema, { vel: 84 })
    voce.melodia(16, `f5:4 a5:4 c6:6 a5:2 | b5:6 g5:6 r:4 | e5:4 g5:4 b5:6 g5:2 | c6:6 a5:6 r:4 | f5:3 a5:3 d6:2 c6:4 a5:4 | b5:3 g5:3 d5:2 g5:4 b5:4 | c6:12 r:4 | b5:4 g#5:4 e5:4 r:4`, { vel: 86 })
    voce.melodia(24, tema, { vel: 90, terza: coro })
    coro.tappeto(32, 40, { voci: 3, basso: 60, alto: 79, vel: 74 })
    voce.melodia(32, 'c6:8 a5:4 c6:4 | d6:8 b5:4 d6:4 | b5:6 g5:2 e5:8 | a5:12 r:4 | c6:8 a5:4 f5:4 | g5:8 b5:4 d6:4 | e6:12 r:4 | r:16', { vel: 80 })
  }),

  // Squizz: si pensa, l'orologio corre. Suona solo sulle domande senza brano.
  squizz: () => brano({ bpm: 112, battute: 32, seme: 41, accordi: [
    'Cm', 'Cm/A#', 'G#7', 'G7', 'Cm', 'Cm/A#', 'G#7', 'G7', 'Cm', 'Cm/A#', 'G#7', 'G7', 'Cm', 'Cm/A#', 'G#7', 'G7',
    'Fm7', 'A#7', 'D#maj7', 'G#maj7', 'Dm7b5', 'G7', 'Cm', 'G7', 'Cm', 'Cm/A#', 'G#7', 'G7', 'Fm7', 'Dm7b5', 'G7', 'G7'] }, (b) => {
    const basso = b.traccia('basso', { programma: 39, volume: 81, riverbero: 10, legato: 0.6 })
    const marimba = b.traccia('marimba', { programma: 12, volume: 88, pan: 40, riverbero: 55 })
    const pizzico = b.traccia('pizzicato', { programma: 45, volume: 52, pan: 84, riverbero: 55, legato: 0.5 })
    const tromba = b.traccia('tromba sordina', { programma: 59, volume: 80, pan: 60, riverbero: 65 })
    const tappeto = b.traccia('tappeto', { programma: 95, volume: 47, pan: 70, riverbero: 80 })
    const vibra = b.traccia('vibrafono', { programma: 11, volume: 118, pan: 48, riverbero: 70 })
    const d = b.batteria('orologio', { volume: 106, riverbero: 40 })
    basso.basso(0, 32, ['1.1.1.1.1.1.8.7.', '1.1.1.1.1.1.5.a.'], { vel: 82 })
    marimba.arpeggio(0, 32, ['0.1.2.1.3.2.1.2.', '0.1.2.3.4.3.2.1.'], { ottava: 4, vel: 66 })
    tappeto.tappeto(8, 32, { voci: 3, vel: 60 })
    d.batti(0, 32, { legno1: 'x.......x.......', legno2: '....x.......x...', hat: ',.,.,.,.,.,.,.,.' }, { vel: -16 })
    d.batti(8, 32, { cassa: 'x.....x.x.......', bordo: '....x.......x..o', maracas: 'o,o,o,o,o,o,o,o,' }, { vel: -16 })
    pizzico.ritmo(0, 32, ['................', '......X...X.....'], { voci: 3, basso: 60, alto: 79, vel: -14 })
    tromba.melodia(8, `r:4 g4:2 c5:2 d#5:4^ d5:2 c5:2 | a#4:4 c5:2 g4:6 r:4 | r:4 g#4:2 c5:2 d#5:4^ f#5:2 d#5:2 | f5:4 d5:2 b4:6 r:4 |
      r:4 g4:2 c5:2 d#5:4^ f5:2 f#5:2 | g5:6 d#5:2 c5:4 r:4 | g#5:4 f#5:2 d#5:4 c5:2 g#4:4 | b4:4 d5:4 g5:4 r:4`, { vel: 84 })
    vibra.melodia(16, `g#4:4 c5:4 d#5:4 c5:4 | d5:6 f5:2 g#5:4 f5:4 | g5:8 d5:4 a#4:4 | c5:8 d#5:4 g5:4 | f5:4 g#5:4 c6:4 g#5:4 | b5:6 g#5:2 g5:4 f5:4 | d#5:4 d5:2 c5:6 r:4 | r:16`, { vel: 86 })
    tromba.melodia(24, 'r:4 g4:2 c5:2 d#5:4^ d5:2 c5:2 | a#4:4 c5:2 g4:6 r:4 | r:4 g#4:2 c5:2 d#5:4^ f#5:2 d#5:2 | f5:4 d5:2 b4:6 r:4 | g#5:6 f5:2 c5:4 g#4:4 | g#4:4 d5:4 f5:4 g#5:4 | g5:12 r:4 | r:16', { vel: 86 })
    d.batti(30, 32, { timpano1: ['x...x...x...x...', 'x.x.x.x.xxxxxxxx'] }, { vel: -26 })
  }),

  // Ruota: varietà del sabato sera, ottoni e basso schiaffeggiato.
  rota: () => brano({ bpm: 132, battute: 32, seme: 53, accordi: [
    'F7', 'F7', 'A#7', 'A#7', 'F7', 'D7', 'Gm7', 'C7', 'F7', 'F7', 'A#7', 'A#7', 'F7', 'D7', 'Gm7 C7', 'F7',
    'A#7', 'Bdim7', 'F7/C', 'D7', 'Gm7', 'C7', 'F7', 'C7', 'A#7', 'Bdim7', 'F7/C', 'D7', 'Gm7', 'Gm7', 'C7', 'C7'] }, (b) => {
    const ottoni = b.traccia('ottoni', { programma: 61, volume: 88, pan: 58, riverbero: 45, legato: 0.75 })
    const basso = b.traccia('basso slap', { programma: 36, volume: 118, riverbero: 10, legato: 0.7 })
    const clavinet = b.traccia('clavinet', { programma: 7, volume: 76, pan: 88, riverbero: 25, legato: 0.6 })
    const organo = b.traccia('organo', { programma: 17, volume: 83, pan: 40, riverbero: 45 })
    const tromba = b.traccia('trombe', { programma: 56, volume: 90, pan: 70, riverbero: 50, legato: 0.75 })
    const d = b.batteria('batteria', { programma: 8, volume: 101, riverbero: 25 })
    basso.basso(0, 32, ['1..1..8.1.5.7.8.', '1..1..8.7.5.3.a.'], { vel: 94 })
    clavinet.ritmo(0, 32, ['..x.x..x..x.x..x', '..x.x..x.x..x.x.'], { voci: 3, basso: 60, alto: 76, vel: -8 })
    d.batti(0, 32, { cassa: ['x.....x.x.x.....', 'x.....x.x.x...x.'], rullante: ['....X..o.o..X..o'], hat: 'x.x.x.x.x.x.x.x.', campanaccio: 'x...x...x...x...' }, { vel: -8 })
    d.batti(16, 32, { tamburello: '..x...x...x...x.' }, { vel: -10 })
    for (const x of [0, 8, 16, 24]) d.batti(x, x + 1, { piatto: 'x...............' }, { vel: -10 })
    for (const x of [7, 15, 23]) d.batti(x, x + 1, { timpano4: '........x.x.....', timpano2: '............x...', timpano1: '..............x.' })
    const a = `f4:2 a4:2 c5:2 d5:3 c5:3 a4:4 | d#5:3! d5:3 c5:2 a4:4 r:4 | a#4:2 d5:2 f5:2 g5:3 f5:3 d5:4 | g#5:3! g5:3 f5:2 d5:4 r:4 | c5:2 f5:4 c5:2 d#5:4 d5:2 c5:2`
    ottoni.melodia(0, `${a} | f#5:4 a5:4 c6:2 a5:2 f#5:4 | g5:3 a#5:3 a5:2 g5:4 f5:4 | e5:2 g5:2 a#5:4 c6:4! r:4`, { vel: 92 })
    ottoni.melodia(8, `${a} | f#5:4 a5:4 c6:2 a5:2 f#5:4 | a#5:3 a5:3 g5:2 e5:4 g5:4 | f5:2 f5:2 r:2 f5:2! r:8`, { vel: 96, terza: tromba })
    const c = `d6:3 a#5:3 f5:2 d5:4 f5:4 | d6:3 b5:3 g#5:2 f5:4 g#5:4 | c6:3 a5:3 f5:2 c5:4 f5:4 | c6:3 a5:3 f#5:2 d5:8 | a#5:4 a5:2 g5:4 d5:2 g5:4`
    organo.melodia(16, `${c} | a#5:4 a5:2 g5:4 e5:2 c5:4 | f5:4 a5:2 c6:4 d6:2 d#6:4 | e6:2 r:2 e6:2 r:2 c6:4 r:4`, { vel: 94, terza: tromba })
    ottoni.melodia(24, `${c} | d6:4 a#5:2 g5:6 a#5:4 | c5+e5+g5+a#5:2! r:2 c5+e5+g5+a#5:2! r:2 c5+e5+g5+a#5:2! r:6 | c5+e5+a#5+d6:4! r:2 c5+e5+a#5+d6:2! r:8`, { vel: 92, terza: organo })
    d.batti(31, 32, { rullante: '........ooxxXXXX' }, { vel: -4 })
  }),

  // Asta: jazz da investigatore privato, mentre si guarda chi alza la mano.
  asta: () => brano({ bpm: 100, battute: 32, seme: 61, swing: 0.25, accordi: [
    'Em9', 'A13', 'Em9', 'A13', 'Cmaj7', 'B7#9', 'Em9', 'B7', 'Em9', 'A13', 'Em9', 'A13', 'Cmaj7', 'B7#9', 'Em9', 'B7',
    'Am7', 'D9', 'Gmaj7', 'Cmaj7', 'F#m7b5', 'B7b9', 'Em9', 'E7', 'Am7', 'D9', 'Gmaj7', 'Cmaj7', 'F#m7b5', 'B7b9', 'Em9', 'B7'] }, (b) => {
    const wah = b.traccia('chitarra', { programma: 28, volume: 108, pan: 92, riverbero: 25, legato: 0.6 })
    const rhodes = b.traccia('piano elettrico', { programma: 4, volume: 61, pan: 46, riverbero: 50, coro: 45 })
    const basso = b.traccia('contrabbasso', { programma: 32, volume: 83, riverbero: 15 })
    const flauto = b.traccia('flauto', { programma: 73, volume: 71, pan: 60, riverbero: 70 })
    const vibra = b.traccia('vibrafono', { programma: 11, volume: 118, pan: 36, riverbero: 65 })
    const ottoni = b.traccia('tromba sordina', { programma: 59, volume: 54, pan: 76, riverbero: 55 })
    const d = b.batteria('batteria', { programma: 32, volume: 105, riverbero: 30 })
    basso.basso(0, 32, ['1--1..5-7-8-5-3-', '1--1..5-8-7-5-a-'], { vel: 92 })
    wah.ritmo(0, 32, ['..o.x..o..o.x.o.', '..o.x..o.o..x..o'], { voci: 3, basso: 59, alto: 76, vel: -8 })
    rhodes.ritmo(0, 32, ['x-----..........', '......x---....x-'], { voci: 4, basso: 55, alto: 74, vel: -12 })
    d.batti(0, 32, { cassa: ['x.....x...x.....', 'x..x......x.....'], bordo: '....x.......x...', ride: 'x...x.o.x...x.o.', pedale: '....o.......o...' }, { vel: -12 })
    d.batti(4, 32, { bongo1: ['..o...o,..o...o.', '..o...o,..o.o,o.'], bongo2: ['...,......,.,...', '...,......,.....'] }, { vel: -14 })
    const a = `r:2 b4:2 e5:2 f#5:2 g5:4 f#5:2 e5:2 | f#5:6^ c#5:6 r:4 | r:2 b4:2 e5:2 f#5:2 g5:2 a5:2 b5:4 | a5:6^ f#5:6 r:4 | g5:4 e5:2 b4:6 e5:4 | d#5:4 f#5:2 a5:4 f#5:2 d#5:4 | e5:10 r:6 | r:8 b4:2 c#5:2 d#5:2 f#5:2`
    vibra.melodia(0, a, { vel: 82 })
    flauto.melodia(8, a, { vel: 88, vibrato: true })
    ottoni.melodia(8, 'r:16 | r:12 a4+c#5:2! r:2 | r:16 | r:12 a4+c#5:2! r:2 | r:16 | r:16 | r:4 g4+b4:3 g4+b4:3! r:6 | r:16', { vel: 80 })
    const c = `c5:4 e5:4 g5:6 e5:2 | f#5:6 e5:2 c5:4 a4:4 | b4:4 d5:4 f#5:6 d5:2 | e5:6 d5:2 b4:4 g4:4 | a4:4 c5:4 e5:6 c5:2 | d#5:4 f#5:4 a5:4 c6:4 | b5:6 g5:2 f#5:4 e5:4`
    vibra.melodia(16, `${c} | g#5:4 e5:4 d5:4 b4:4`, { vel: 86 })
    flauto.melodia(24, `${c} | d#5:8 r:8`, { vel: 92, vibrato: true, terza: vibra })
    for (const x of [15, 31]) d.batti(x, x + 1, { rullante: '........o.o.oxxx' }, { vel: -14 })
  }),

  // Fotten, solo tabellone e VS: la schermata di scelta dei lottatori in sala giochi.
  fotten: () => brano({ bpm: 138, battute: 32, seme: 71, accordi: [
    'E5', 'E5', 'C5 D5', 'E5', 'E5', 'G5 A5', 'C5 D5', 'B5', 'Em', 'Em', 'C D', 'Em', 'Em', 'G A', 'C D', 'B',
    'Am', 'Bm', 'C', 'D', 'Am', 'Bm', 'C', 'B7', 'Em', 'Em', 'C D', 'Em', 'Em', 'G A', 'C D', 'B'] }, (b) => {
    const ritmica = b.traccia('chitarra distorta', { programma: 30, volume: 72, pan: 30, riverbero: 25, legato: 0.65 })
    const ritmica2 = b.traccia('chitarra distorta 2', { programma: 29, volume: 79, pan: 98, riverbero: 25, legato: 0.65 })
    const basso = b.traccia('basso', { programma: 34, volume: 118, riverbero: 5, legato: 0.8 })
    const solista = b.traccia('sintetizzatore', { programma: 81, volume: 77, pan: 58, riverbero: 55, coro: 40 })
    const chitarra = b.traccia('chitarra solista', { programma: 30, volume: 79, pan: 70, riverbero: 60 })
    const colpi = b.traccia('colpi d\'orchestra', { programma: 55, volume: 102, pan: 64, riverbero: 50 })
    const ottoni = b.traccia('ottoni sintetici', { programma: 62, volume: 66, pan: 46, riverbero: 50 })
    const d = b.batteria('batteria', { programma: 16, volume: 105, riverbero: 25 })
    for (const [t, x] of [[ritmica, 0], [ritmica2, 1]]) t.ritmo(0, 32, x ? ['X.xxX.xxX.x-xxX-', 'X.xxX.xxX---X---'] : ['X.xxX.xxX.xxX-X-', 'X.xxX.xxX---X---'], { voci: 2, basso: 40 + x * 7, alto: 58 + x * 7, vel: -10, quinta: true })
    basso.basso(0, 32, ['1.111.111.111.8.', '1.111.111.115.a.'], { vel: 96 })
    d.batti(0, 32, { cassa: ['x..x..x.x..x..x.', 'x..x..x.x.x...xx'], rullante: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { vel: -4 })
    for (const x of [0, 4, 8, 12, 16, 20, 24, 28]) d.batti(x, x + 1, { piatto: 'x...............' }, { vel: -10 })
    for (const x of [7, 15, 23, 31]) d.batti(x, x + 1, { timpano4: '........xx......', timpano3: '..........xx....', timpano2: '............xx..', timpano1: '..............XX' })
    for (const x of [0, 4, 8, 12]) colpi.melodia(x, 'e4:4! r:12', { vel: 96 })
    colpi.melodia(7, 'b3:2! r:2 b3:2! r:2 b3:4! r:4', { vel: 92 })
    const tema = `e5:6 g5:2 f#5:4 e5:2 d5:2 | e5:4 b4:8 r:4 | g5:6 e5:2 a5:6 f#5:2 | b5:12 r:4 | b5:4 a5:2 g5:2 f#5:4 g5:2 a5:2 | b5:6 g5:2 c#6:6 a5:2 | c6:4 b5:4 a5:4 f#5:4 | d#5:4 f#5:4 b5:4 r:4`
    solista.melodia(8, tema, { vel: 90 })
    chitarra.melodia(16, `a5:6^ e5:2 c6:6^ a5:2 | b5:6^ f#5:2 d6:6^ b5:2 | e6:8^ d6:4 c6:4 | d6:6 a5:2 f#5:4 a5:4 | c6:3 b5:3 a5:2 e5:4 a5:4 | d6:3 c#6:3 b5:2 f#5:4 b5:4 | e6:6^ d6:2 c6:4 g5:4 | b5:4 d#6:4 f#6:4^ r:4`, { ottava: -1, vel: 94, vibrato: true })
    ottoni.ritmo(16, 24, ['X--.X--.X-......', 'X--.X--.X---....'], { voci: 3, basso: 57, alto: 74, vel: -8 })
    solista.melodia(24, tema, { vel: 94, terza: ottoni })
    chitarra.melodia(24, 'r:16 | r:4 e5:2 g5:2 a5:2 b5:2 d6:4^ | r:16 | r:4 b5:2 a5:2 g5:2 e5:2 d5:4 | r:16 | r:16 | r:16 | r:16', { ottava: -1, vel: 84 })
  }),

  // Missioni: infiltrazione notturna, frequenza sbagliata.
  missioni: () => brano({ bpm: 92, battute: 32, seme: 83, accordi: [
    'Fm', 'Fm', 'C#maj7', 'C7', 'Fm', 'G#', 'A#m', 'C7', 'Fm', 'Fm', 'C#maj7', 'C7', 'Fm', 'G#', 'A#m', 'C7',
    'A#m7', 'D#7', 'G#maj7', 'C#maj7', 'Gm7b5', 'C7', 'Fm', 'C7', 'Fm', 'Fm', 'C#maj7', 'C7', 'Fm', 'G#', 'A#m', 'C7sus4 C7'].map((x) => x.replace('C7sus4', 'C7')) }, (b) => {
    const basso = b.traccia('basso sintetico', { programma: 38, volume: 114, riverbero: 20, legato: 0.55 })
    const archi = b.traccia('archi', { programma: 48, volume: 90, pan: 78, riverbero: 85 })
    const tremolo = b.traccia('tremolo', { programma: 44, volume: 85, pan: 44, riverbero: 85 })
    const arpa = b.traccia('arpa', { programma: 46, volume: 106, pan: 36, riverbero: 80 })
    const corno = b.traccia('corno', { programma: 60, volume: 92, pan: 60, riverbero: 85 })
    const flauto = b.traccia('flauto', { programma: 77, volume: 91, pan: 70, riverbero: 90 })
    const timpani = b.traccia('timpani', { programma: 47, volume: 118, pan: 64, riverbero: 60 })
    const d = b.batteria('percussioni', { programma: 25, volume: 89, riverbero: 45 })
    basso.basso(0, 32, ['1.1.8.1.1.7.5.1.', '1.1.8.1.7.5.3.a.'], { vel: 84 })
    tremolo.tappeto(0, 8, { voci: 3, basso: 60, alto: 77, vel: 56 })
    archi.tappeto(8, 32, { voci: 4, basso: 53, alto: 74, vel: 66 })
    arpa.arpeggio(0, 32, ['0-2-4-3-', '0-1-3-5-'].map((x) => x + x), { ottava: 4, vel: 62 })
    timpani.basso(0, 32, ['1...............', '1.........1.1...'], { ottava: 2, vel: 84 })
    d.batti(0, 32, { hat: ['x.,.x.,.x.,.x.,o'], bordo: ['............x...', '....x.......x..x'] }, { vel: -18 })
    d.batti(8, 32, { cassa: 'x.....x...x.....', conga2: '..o..o....o..o..', conga3: '......o.......o.' }, { vel: -12 })
    corno.melodia(8, `f4:12 g4:2 g#4:2 | c5:10 r:2 a#4:2 g#4:2 | g#4:8 f4:4 g#4:4 | g4:12 r:4 | f4:4 g#4:4 c5:6 c#5:2 | d#5:12 c5:4 | c#5:6 c5:2 a#4:4 f4:4 | e4:4 g4:4 a#4:4 c5:4`, { vel: 86 })
    flauto.melodia(16, `c#5:8 f5:6 d#5:2 | c#5:4 a#4:4 g4:8 | c5:8 d#5:6 c#5:2 | c5:4 g#4:4 f4:8 | a#4:6 c#5:2 f5:6 c#5:2 | e5:6 c5:2 g4:4 a#4:4 | g#4:12 g4:4 | g4:12 r:4`, { vel: 86, ottava: 0, vibrato: true })
    corno.melodia(24, `f4:12 g4:2 g#4:2 | c5:10 r:2 a#4:2 g#4:2 | g#4:8 f4:4 g#4:4 | g4:12 r:4 | f4:4 g#4:4 c5:6 c#5:2 | d#5:12 c5:4 | c#5:6 c5:2 a#4:4 f4:4 | e4:4 g4:4 c5:8`, { vel: 92, terza: tremolo })
    d.batti(23, 24, { rullante: ',,,,ooooooooxxxx' }, { vel: -22 })
    d.batti(31, 32, { rullante: '........,,,,oooo' }, { vel: -22 })
  }),

  // Tombola: tarantella da pianola, col tamburello.
  tombola: () => brano({ bpm: 126, battute: 64, passi: 6, perTempo: 3, seme: 97, accordi: [
    'Am', 'Am', 'E7', 'E7', 'E7', 'E7', 'Am', 'Am', 'Am', 'A7', 'Dm', 'Dm', 'Am', 'E7', 'Am', 'Am',
    'C', 'C', 'G7', 'G7', 'G7', 'G7', 'C', 'E7', 'F', 'F', 'C', 'C', 'E7', 'E7', 'Am', 'Am'] }, (b) => {
    const fisa = b.traccia('fisarmonica', { programma: 21, volume: 101, pan: 56, riverbero: 45, legato: 0.85 })
    const mandolino = b.traccia('mandolino', { programma: 25, volume: 98, pan: 84, riverbero: 50, legato: 0.7 })
    const chitarra = b.traccia('chitarra', { programma: 24, volume: 78, pan: 36, riverbero: 35, legato: 0.6 })
    const tuba = b.traccia('basso tuba', { programma: 58, volume: 118, riverbero: 20, legato: 0.6 })
    const clarinetto = b.traccia('clarinetto', { programma: 71, volume: 68, pan: 70, riverbero: 50 })
    const d = b.batteria('tamburello', { volume: 80, riverbero: 35 })
    tuba.basso(0, 64, ['1..5..', '1..5..'], { vel: 92 })
    chitarra.ritmo(0, 64, '.xx.xx', { voci: 3, basso: 55, alto: 72, vel: -10 })
    d.batti(0, 64, { tamburello: ['xoxxox', 'xoxXxx'] }, { vel: -10 })
    d.batti(16, 64, { cassa: 'x.....', bordo: '...x..' }, { vel: -12 })
    const a = `a4:1 c5:1 e5:1 a5:2 e5:1 | c5:1 b4:1 a4:1 e5:3 | g#4:1 b4:1 d5:1 e5:2 d5:1 | c5:1 b4:1 g#4:1 b4:3 | e5:1 d5:1 b4:1 g#4:2 b4:1 | d5:1 c5:1 b4:1 e5:3 | a5:1 g#5:1 a5:1 e5:2 c5:1 | a4:3 r:3 |
      a4:1 c5:1 e5:1 a5:2 e5:1 | g5:1 e5:1 c#5:1 a4:3 | d5:1 f5:1 a5:1 d6:2 a5:1 | f5:1 e5:1 d5:1 a5:3 | c6:1 b5:1 a5:1 e5:2 c5:1 | b4:1 c5:1 d5:1 g#5:2 e5:1 | a5:1 e5:1 c5:1 a4:3 | a4:1 r:2 a5:1! r:2`
    const c = `g5:2 e5:1 c5:2 e5:1 | g5:1 a5:1 g5:1 e5:3 | f5:2 d5:1 b4:2 d5:1 | f5:1 g5:1 f5:1 d5:3 | b4:1 d5:1 g5:1 f5:2 d5:1 | a5:1 g5:1 f5:1 d5:2 b4:1 | c5:1 e5:1 g5:1 c6:3 | b5:1 g#5:1 e5:1 d5:3 |
      c6:2 a5:1 f5:2 a5:1 | c6:1 d6:1 c6:1 a5:3 | g5:2 e5:1 c5:2 e5:1 | g5:1 a5:1 g5:1 e5:3 | e5:1 g#5:1 b5:1 d6:2 b5:1 | c6:1 b5:1 g#5:1 e5:3 | a5:1 c6:1 a5:1 e5:2 c5:1 | a4:3 r:3`
    fisa.melodia(0, a, { vel: 90 })
    clarinetto.melodia(16, c, { vel: 88 })
    mandolino.melodia(32, a, { vel: 98, terza: fisa })
    fisa.melodia(48, c, { vel: 94, terza: clarinetto })
    mandolino.arpeggio(16, 32, '012321', { ottava: 4, vel: 66 })
    mandolino.arpeggio(48, 64, '012321', { ottava: 4, vel: 70 })
  }),

  // Classifica: la sigla della domenica sportiva in televisione.
  classifica: () => brano({ bpm: 126, battute: 32, seme: 101, accordi: [
    'G', 'D/F#', 'Em7', 'C', 'G/B', 'Am7', 'C', 'D', 'G', 'D/F#', 'Em7', 'C', 'G/B', 'Am7', 'C', 'D',
    'D#', 'F', 'G', 'G', 'D#', 'F', 'D7sus4', 'D7', 'G', 'D/F#', 'Em7', 'C', 'G/B', 'Am7', 'C D', 'G'] }, (b) => {
    const ottoni = b.traccia('ottoni sintetici', { programma: 62, volume: 100, pan: 58, riverbero: 50, coro: 30 })
    const piano = b.traccia('piano', { programma: 1, volume: 95, pan: 44, riverbero: 35, legato: 0.8 })
    const basso = b.traccia('basso', { programma: 36, volume: 118, riverbero: 10, legato: 0.75 })
    const chitarra = b.traccia('chitarra', { programma: 29, volume: 69, pan: 94, riverbero: 40, legato: 0.8 })
    const sax = b.traccia('sax', { programma: 65, volume: 98, pan: 66, riverbero: 60 })
    const archi = b.traccia('archi', { programma: 50, volume: 61, pan: 76, riverbero: 65 })
    const trombe = b.traccia('ottoni', { programma: 61, volume: 74, pan: 48, riverbero: 50 })
    const d = b.batteria('batteria', { programma: 16, volume: 102, riverbero: 25 })
    basso.basso(0, 32, ['1.1.8.1.1.5.8.5.', '1.1.8.1.5.8.7.a.'], { vel: 94 })
    piano.ritmo(0, 32, ['X--x--X---x--x--', 'X--x--X--x--x-x-'], { voci: 3, basso: 60, alto: 79, vel: -12 })
    chitarra.ritmo(8, 32, ['x-------x---x-x-'], { voci: 2, basso: 48, alto: 66, vel: -14, quinta: true })
    archi.tappeto(0, 32, { voci: 3, basso: 60, alto: 79, vel: 62 })
    d.batti(0, 32, { cassa: ['x..x..x.x.x.....', 'x..x..x.x.x..x..'], rullante: '....X.......X..o', hat: 'xoxoxoxoxoxoxoxo' }, { vel: -8 })
    for (const x of [0, 8, 16, 24]) d.batti(x, x + 1, { piatto: 'x...............' }, { vel: -10 })
    for (const x of [7, 15, 23, 31]) d.batti(x, x + 1, { timpano4: '........x.x.....', timpano3: '...........x....', timpano2: '............xx..', timpano1: '..............xX' })
    const tema = `d5:3 g5:3 b5:6 a5:2 g5:2 | a5:6 f#5:2 d5:8 | b4:3 e5:3 g5:6 f#5:2 e5:2 | g5:6 e5:2 c5:8 | d5:3 g5:3 b5:6 c6:2 d6:2 | c6:6 a5:2 e5:4 a5:4`
    ottoni.melodia(0, `${tema} | g5:4 a5:4 b5:4 c6:4 | a5:12 r:4`, { vel: 88 })
    sax.melodia(8, `${tema} | g5:4 a5:4 b5:4 c6:4 | a5:12 r:4`, { vel: 90, vibrato: true })
    trombe.ritmo(8, 16, ['................', '..........X-X---'], { voci: 3, basso: 60, alto: 77, vel: -10 })
    ottoni.melodia(16, `a#5:6 g5:2 d#5:4 g5:4 | c6:6 a5:2 f5:4 a5:4 | b5:10 r:2 a5:2 b5:2 | d6:6 b5:2 g5:8 | a#5:3 a#5:3 c6:2 a#5:4 g5:4 | c6:3 c6:3 d6:2 c6:4 a5:4 | d6:8 c6:4 a5:4 | f#5:4 a5:4 d6:4 r:4`, { vel: 92, terza: trombe })
    ottoni.melodia(24, `${tema} | g5:4 b5:4 a5:4 f#5:4 | g5:8 r:8`, { vel: 94, terza: sax })
  }),
}
