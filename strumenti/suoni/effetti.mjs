// Gli effetti sonori della TV, in millesimi di secondo. `livello` è il volume percepito nel momento più forte (LUFS): i ticchettii piano, le feste forti.
import { effetto } from './notazione.mjs'

const FESTA = -14, NORMALE = -17, PIANO = -22, TIC = -27

export const EFFETTI = {
  // ---------- di tutta la serata
  /** Annuncio della regia: il din don dell'aeroporto. */
  annuncio: () => effetto(2200, ({ voce }) => {
    voce(11, { riverbero: 90 }).scala(0, 'e5+g5 c5+e5 f5+a5 c6+e5', 260, 900, 92)
  }, { livello: NORMALE }),
  /** Promemoria della mezzanotte: due rintocchi. */
  promemoria: () => effetto(3400, ({ voce }) => {
    const c = voce(14, { riverbero: 90 }); c.suona(0, 'g4 d5', 1500, 104); c.suona(900, 'c4 g4', 2300, 108)
  }, { livello: NORMALE }),
  /** Ultimi dieci secondi: uno al secondo. */
  secondo: () => effetto(800, ({ voce, tamburi }) => {
    voce(80, { riverbero: 30 }).suona(0, 'a5', 110, 92); voce(47).suona(0, 'a2', 500, 112); tamburi().colpo(0, 'legno1', 110)
  }, { livello: NORMALE }),
  /** Mezzanotte: campane, colpo d'orchestra e fanfara. */
  mezzanotte: () => effetto(6500, ({ voce, tamburi }) => {
    voce(55).suona(0, 'c4 g4', 700, 118)
    const t = voce(61, { riverbero: 70 }); t.scala(0, 'c4+e4+g4 c4+e4+g4 c4+e4+g4', 170, 130, 104); t.suona(520, 'e4 g4 c5', 420, 112); t.suona(980, 'f4 a4 c5', 300, 108); t.suona(1300, 'g4 b4 d5', 300, 112); t.suona(1650, 'g4 c5 e5', 2300, 120)
    voce(48, { riverbero: 80 }).suona(520, 'c3 g3 c4 e4', 3500, 96)
    const c = voce(14, { riverbero: 100 }); for (let i = 0; i < 5; i++) c.suona(520 + i * 1050, i % 2 ? 'g4' : 'c5', 1900, 100)
    voce(9, { riverbero: 80 }).scala(1650, 'c6 e6 g6 c7 g6 e6 c7 e7', 95, 500, 86)
    const d = tamburi(48); for (const x of [0, 520, 1650]) d.colpo(x, 'piatto', 112); for (let i = 0; i < 8; i++) d.colpo(1300 + i * 44, 'rullante', 60 + i * 7)
  }, { livello: FESTA + 1 }),
  /** Un'attività nuova va in onda: lo stacchetto. */
  stacco: () => effetto(1700, ({ voce, tamburi }) => {
    voce(119, { volume: 90 }).suona(0, 'c4', 420, 90)
    voce(62, { riverbero: 60 }).scala(400, 'g4+b4+d5 a4+c#5+e5', 150, 120, 100); voce(62, { riverbero: 60 }).suona(700, 'b4 d#5 f#5', 650, 112)
    const d = tamburi(24); d.colpo(400, 'cassa', 108); d.colpo(550, 'cassa', 100); d.colpo(700, 'mani', 115); d.colpo(700, 'piatto2', 84)
  }, { livello: NORMALE }),

  // ---------- anni e tutorial
  /** L'anno piomba in scena: quattro cifre, quattro tonfi, coi tempi dell'animazione. */
  anno: () => effetto(3200, ({ voce, tamburi }) => {
    const t = voce(116, { riverbero: 60 }), o = voce(61, { riverbero: 60 }), d = tamburi(16)
    ;['c3', 'c3', 'e3', 'g3'].forEach((n, i) => { t.suona(330 + i * 170, n, 400, 112 + i * 4); d.colpo(330 + i * 170, i < 3 ? 'timpano2' : 'timpano1', 104) })
    o.suona(1050, 'c4 e4 g4', 130, 104); o.suona(1220, 'c4 e4 g4', 130, 106); o.suona(1400, 'd4 f#4 a4 d5', 1100, 116); d.colpo(1400, 'piatto', 108)
    voce(114, { riverbero: 50 }).scala(1400, 'd5 f#5 a5 d6', 110, 260, 92)
  }, { livello: FESTA - 1 }),
  /** Si volta pagina. */
  pagina: () => effetto(420, ({ voce, tamburi }) => {
    const d = tamburi(24); d.colpo(0, 'bordo', 70); voce(98, { riverbero: 50 }).suona(30, 'e6', 200, 70); voce(98, { riverbero: 50 }).suona(100, 'b6', 260, 74)
  }, { livello: PIANO }),

  // ---------- Squizz: mai mentre c'è un brano
  /** Domanda nuova. */
  domanda: () => effetto(1100, ({ voce, tamburi }) => {
    voce(12, { riverbero: 50 }).scala(0, 'g4 c5 d#5 g5', 70, 160, 92, 4); voce(62, { riverbero: 60 }).suona(300, 'c5 g5', 420, 98); tamburi().colpo(300, 'splash', 78)
  }, { livello: NORMALE - 1 }),
  /** Gli ultimi secondi per rispondere. */
  tic: () => effetto(160, ({ tamburi }) => { tamburi().colpo(0, 'legno1', 96) }, { livello: TIC + 2 }),
  /** Tempo scaduto. */
  tempo: () => effetto(900, ({ voce }) => { const g = voce(63, { riverbero: 30 }); g.suona(0, 'a2 d#3', 160, 108); g.suona(210, 'a2 d#3', 420, 112) }, { livello: NORMALE - 2 }),
  /** Qualcuno l'ha azzeccata. */
  giusta: () => effetto(1500, ({ voce }) => {
    voce(9, { riverbero: 60 }).scala(0, 'e6 g6 c7', 85, 700, 96); voce(61, { riverbero: 50, volume: 84 }).scala(0, 'c5+e5 e5+g5', 170, 150, 92); voce(61, { riverbero: 50, volume: 84 }).suona(340, 'e5 g5 c6', 600, 102)
  }, { livello: NORMALE }),
  /** Non l'ha azzeccata nessuno. */
  nessuno: () => effetto(1900, ({ voce }) => {
    const t = voce(59, { riverbero: 40 }); t.suona(0, 'd#4', 260, 98); t.suona(300, 'd4', 260, 98); t.suona(600, 'c#4', 260, 98); t.suona(900, 'c4', 850, 104)
    for (let i = 0; i < 9; i++) t.piega(1000 + i * 80, i % 2 ? -0.7 : 0)
  }, { livello: NORMALE - 1 }),
  /** Prezzo esatto: si apre la cassa. */
  esatto: () => effetto(3000, ({ voce, tamburi }) => {
    const d = tamburi(); d.colpo(0, 'bordo', 100); d.colpo(70, 'triangolo2', 120); d.colpo(120, 'campana', 110); for (let i = 0; i < 14; i++) d.colpo(260 + i * 55, i % 3 ? 'triangolo1' : 'agogo1', 60 + (i % 4) * 9)
    voce(61, { riverbero: 60 }).scala(260, 'g4+b4+d5 g4+b4+d5 g4+b4+d5', 130, 100, 100); voce(61, { riverbero: 60 }).suona(700, 'g4 c5 e5 g5', 1500, 116); d.colpo(700, 'piatto', 100)
    voce(9, { riverbero: 70 }).scala(700, 'c6 e6 g6 c7 e7 g6 c7 e7', 90, 420, 84)
  }, { livello: FESTA }),

  // ---------- Ruota
  /** La leva parte. */
  leva: () => effetto(1300, ({ voce, tamburi }) => {
    const d = tamburi(); d.colpo(0, 'guiro2', 116); d.colpo(180, 'legno2', 110); d.colpo(200, 'cassa', 100)
    voce(114, { riverbero: 40 }).scala(220, 'f4 a4 c5 f5 a5 c6 f6', 62, 190, 78, 4)
  }, { livello: NORMALE }),
  /** Uno spicchio passa sotto la freccia. */
  spicchio: () => effetto(90, ({ tamburi }) => { tamburi().colpo(0, 'clave', 100) }, { livello: TIC }),
  /** Vince lire o punti. */
  bene: () => effetto(2000, ({ voce, tamburi }) => {
    const o = voce(61, { riverbero: 55 }); o.scala(0, 'f4+a4+c5 f4+a4+c5 a4+c5+f5', 150, 120, 102); o.suona(520, 'c5 f5 a5', 900, 114)
    const d = tamburi(8); d.colpo(0, 'rullante', 92); d.colpo(150, 'rullante', 92); d.colpo(300, 'rullante', 100); d.colpo(520, 'piatto', 100); d.colpo(520, 'cassa', 108); voce(9, { riverbero: 60 }).scala(520, 'f6 a6 c7', 80, 400, 84)
  }, { livello: FESTA - 1 }),
  /** Perde: il trombone che si prende gioco. */
  male: () => effetto(2300, ({ voce, tamburi }) => {
    const t = voce(57, { riverbero: 45 }); ['a#3', 'a3', 'g#3'].forEach((n, i) => t.suona(i * 330, n, 290, 104)); t.suona(990, 'g3', 1050, 112)
    for (let i = 0; i <= 12; i++) t.piega(1300 + i * 58, -1.9 * (i / 12) + (i % 2 ? 0.3 : 0))
    tamburi(8).colpo(2050, 'cassa', 90)
  }, { livello: NORMALE + 1 }),
  /** È uscito un gacha. */
  jackpot: () => effetto(3600, ({ voce, tamburi }) => {
    const d = tamburi(8); for (let i = 0; i < 12; i++) d.colpo(i * 50, 'rullante', 64 + i * 4); for (let i = 0; i < 16; i++) d.colpo(640 + i * 110, i % 2 ? 'agogo2' : 'agogo1', 84)
    const o = voce(61, { riverbero: 60 }); o.scala(640, 'c5+f5 c5+f5 c5+f5 d#5+g#5 f5+a#5', 160, 130, 108); o.suona(1480, 'f4 a4 c5 f5', 1600, 120); d.colpo(640, 'piatto', 104); d.colpo(1480, 'piatto2', 116); d.colpo(1480, 'cassa', 116)
    voce(9, { riverbero: 70 }).scala(1480, 'f6 a6 c7 f7 c7 a6 f6 a6 c7 f7', 80, 360, 86); voce(46, { riverbero: 70 }).scala(0, 'f3 a3 c4 f4 a4 c5 f5 a5 c6 f6', 58, 500, 90)
  }, { livello: FESTA }),

  // ---------- Asta
  /** Si apre un lotto. */
  lotto: () => effetto(1900, ({ voce, tamburi }) => {
    const d = tamburi(48); for (let i = 0; i < 12; i++) d.colpo(i * 48, 'rullante', 46 + i * 5); d.colpo(600, 'piatto', 92); voce(48, { riverbero: 70 }).suona(600, 'e4 g4 b4 e5', 850, 104); voce(11, { riverbero: 70 }).scala(600, 'e5 g5 b5 e6', 90, 600, 88)
  }, { livello: NORMALE }),
  /** Offerta nuova: la moneta. */
  offerta: () => effetto(700, ({ voce, tamburi }) => { voce(9, { riverbero: 45 }).suona(0, 'b6', 70, 96); voce(9, { riverbero: 45 }).suona(75, 'e7', 420, 104); tamburi().colpo(0, 'triangolo1', 84) }, { livello: NORMALE - 1 }),
  /** E uno, e due: una martellata. */
  martello: () => effetto(700, ({ voce, tamburi }) => { const d = tamburi(48); d.colpo(0, 'legno2', 120); d.colpo(0, 'bordo', 112); voce(115, { riverbero: 60 }).suona(0, 'c4', 200, 120); voce(116, { riverbero: 60, volume: 84 }).suona(0, 'g3', 300, 100) }, { livello: NORMALE + 1 }),
  /** Aggiudicato: tre colpi e l'applauso. */
  aggiudicato: () => effetto(3800, ({ voce, tamburi }) => {
    const d = tamburi(48), w = voce(115, { riverbero: 60 }), t = voce(116, { riverbero: 60, volume: 90 })
    for (const x of [0, 190, 420]) { d.colpo(x, 'legno2', 120); d.colpo(x, 'bordo', 116); w.suona(x, 'c4', 200, 122); t.suona(x, 'g3', 300, 108) }
    voce(61, { riverbero: 60 }).suona(700, 'g4 b4 e5', 900, 108); d.colpo(700, 'piatto', 96); const a = voce(126, { riverbero: 50, volume: 100 }); a.suona(650, 'c5', 2700, 104); a.suona(700, 'e4', 2700, 96); a.cresce(2300, 3500, 127, 0)
  }, { livello: FESTA - 1 }),

  // ---------- gacha
  /** La manovella della macchina, uno scatto. */
  manovella: () => effetto(420, ({ tamburi }) => { const d = tamburi(); d.colpo(0, 'guiro1', 112); d.colpo(90, 'legno2', 92); d.colpo(110, 'bordo', 90) }, { livello: PIANO + 1 }),
  /** Cade la pallina, e rimbalza. */
  pallina: () => effetto(1500, ({ voce, tamburi }) => {
    const x = voce(13, { riverbero: 45 }), d = tamburi(); [0, 330, 570, 740, 860, 940, 995].forEach((q, i) => { x.suona(q, ['c6', 'g5', 'e5', 'c5', 'g4', 'e4', 'c4'][i], 120, 112 - i * 10); d.colpo(q, 'legno1', 104 - i * 11) })
  }, { livello: NORMALE - 1 }),
  /** Ecco il pezzo. */
  pezzo: () => effetto(2200, ({ voce, tamburi }) => {
    voce(46, { riverbero: 70 }).scala(0, 'g4 b4 d5 g5 b5 d6', 45, 400, 88); const o = voce(61, { riverbero: 60 }); o.suona(270, 'd4 g4 b4', 130, 104); o.suona(450, 'g4 b4 d5 g5', 1100, 114); tamburi().colpo(450, 'piatto', 100); voce(9, { riverbero: 70 }).scala(450, 'g6 b6 d7', 90, 500, 84)
  }, { livello: FESTA - 1 }),
  /** È foil: luccica tutto. */
  foil: () => effetto(4600, ({ voce, tamburi }) => {
    const d = tamburi(48); d.colpo(520, 'piatto', 116); d.colpo(1700, 'piatto2', 112); for (let i = 0; i < 10; i++) d.colpo(i * 52, 'rullante', 60 + i * 6)
    voce(46, { riverbero: 80 }).scala(0, 'd4 f#4 a4 d5 f#5 a5 d6 f#6 a6 d7', 50, 700, 92); voce(55).suona(520, 'd4', 500, 112)
    const o = voce(61, { riverbero: 65 }); o.scala(520, 'd4+f#4+a4 d4+f#4+a4 d4+f#4+a4', 140, 115, 108); o.suona(960, 'f4 a4 c5', 330, 112); o.suona(1310, 'g4 a#4 d5', 360, 114); o.suona(1700, 'f#4 a4 d5 f#5', 2100, 122)
    voce(9, { riverbero: 90 }).scala(1700, 'd7 a6 f#6 d7 a6 f#6 d7 a6 f#6 d7 a6 f#6 d7 a6 f#6 d7', 82, 300, 90); voce(52, { riverbero: 90 }).suona(1700, 'd4 a4 d5 f#5', 2200, 100)
  }, { livello: FESTA + 1 }),
  /** Chi era in testa quest'anno vince un gacha. */
  vincitore: () => effetto(4200, ({ voce, tamburi }) => {
    const o = voce(56, { riverbero: 65 }), h = voce(60, { riverbero: 65 }); o.scala(0, 'g4+c5 g4+c5 g4+c5', 150, 125, 106); o.suona(470, 'c5 e5', 400, 112); o.suona(900, 'g4 c5', 260, 106); o.suona(1180, 'c5 e5', 260, 110); o.suona(1480, 'e5 g5', 1900, 120)
    h.suona(470, 'c4 g4', 900, 100); h.suona(1480, 'c4 e4 g4', 1900, 108); const t = voce(47, { riverbero: 50 }); for (const x of [0, 470, 1480]) t.suona(x, 'c3', 500, 112); const d = tamburi(48); for (let i = 0; i < 7; i++) d.colpo(1180 + i * 43, 'rullante', 60 + i * 7); d.colpo(1480, 'piatto', 110)
  }, { livello: FESTA }),

  // ---------- missioni
  /** Missione svelata: la radio si apre e chiama. */
  missione: () => effetto(2600, ({ voce, tamburi }) => {
    const r = voce(122, { riverbero: 20, volume: 84 }); r.suona(0, 'c6', 260, 96); const q = voce(80, { riverbero: 35 }); for (const x of [240, 620]) { q.suona(x, 'f5', 70, 100); q.suona(x + 80, 'c6', 70, 100); q.suona(x + 160, 'g#5', 120, 100) }
    voce(44, { riverbero: 80 }).suona(1050, 'f3 g#3 c4', 1200, 108); voce(47, { riverbero: 60 }).suona(1050, 'f2', 900, 118); tamburi(48).colpo(1050, 'cassa', 112)
  }, { livello: NORMALE + 1 }),

  // ---------- tombola
  /** Un evento è successo: si scuote il sacchetto, poi la campanella. */
  casella: () => effetto(2100, ({ voce, tamburi }) => {
    const d = tamburi(); [0, 95, 190, 285, 380, 475].forEach((x, i) => { d.colpo(x, i % 2 ? 'cabasa' : 'maracas', 100 + i * 3); d.colpo(x + 40, i % 2 ? 'legno1' : 'legno2', 50 + i * 4) }); voce(14, { riverbero: 60, volume: 90 }).suona(620, 'a4 e5', 900, 104); voce(9, { riverbero: 60 }).scala(620, 'a6 e7', 120, 500, 92)
  }, { livello: NORMALE }),
  /** Premio della tombola: festa di paese. */
  premio: () => effetto(4200, ({ voce, tamburi }) => {
    const f = voce(21, { riverbero: 50 }), t = voce(56, { riverbero: 60 }), b = voce(58, { riverbero: 30 }), d = tamburi()
    ;['a4+c#5', 'c#5+e5', 'e5+a5', 'c#5+e5', 'e5+a5', 'a5+c#6'].forEach((n, i) => { f.suona(i * 160, n.replace('+', ' '), 140, 104); t.suona(i * 160, n.split('+')[1], 130, 98) })
    f.suona(960, 'b4 d5 g#5', 300, 104); t.suona(960, 'g#5', 280, 100); f.suona(1290, 'a4 c#5 e5 a5', 2000, 112); t.suona(1290, 'c#5 e5 a5', 1900, 114); for (const [x, n] of [[0, 'a2'], [480, 'e2'], [960, 'e2'], [1290, 'a2']]) b.suona(x, n, 300, 112)
    for (let i = 0; i < 24; i++) d.colpo(i * 80, 'tamburello', i % 3 ? 74 : 104); d.colpo(1290, 'piatto', 106)
  }, { livello: FESTA }),

  // ---------- Fotten: tabellone e VS, mai durante l'incontro
  /** Compare la sfida. */
  sfida: () => effetto(2600, ({ voce, tamburi }) => {
    voce(119, { volume: 100 }).suona(0, 'c4', 380, 104); voce(55, { riverbero: 60 }).suona(380, 'e3 e4', 600, 120); voce(30, { riverbero: 50 }).suona(380, 'e2 b2 e3', 1500, 112); const d = tamburi(16); d.colpo(380, 'cassa', 120); d.colpo(380, 'piatto', 116); voce(14, { riverbero: 80, volume: 80 }).suona(380, 'e3', 1900, 110)
  }, { livello: FESTA - 1 }),
  /** Uno sfidante è pronto. */
  pronto: () => effetto(900, ({ voce, tamburi }) => { voce(81, { riverbero: 40 }).scala(0, 'e4 b4 e5 g5 b5 e6', 45, 90, 92, 3); tamburi(16).colpo(270, 'mani', 104) }, { livello: NORMALE - 1 }),
  /** Finito il torneo. */
  campione: () => effetto(5000, ({ voce, tamburi }) => {
    const c = voce(30, { riverbero: 55, volume: 88 }), o = voce(61, { riverbero: 60 }), d = tamburi(16)
    ;[[0, 'c3 g3', 'c5 e5'], [330, 'c3 g3', 'c5 e5'], [500, 'd3 a3', 'd5 f#5'], [830, 'd3 a3', 'd5 f#5'], [1000, 'e3 b3', 'e5 g#5 b5']].forEach(([x, g, n], i) => { const l = i === 4 ? 2700 : 150; c.suona(x, g, l, 112); o.suona(x, n, l, 112); d.colpo(x, 'cassa', 116); d.colpo(x, i === 4 ? 'piatto' : 'rullante', 110) })
    for (let i = 0; i < 12; i++) d.colpo(1500 + i * 90, ['timpano4', 'timpano3', 'timpano2', 'timpano1'][i >> 2] ?? 'timpano1', 96); d.colpo(2620, 'piatto2', 114); d.colpo(2620, 'cassa', 116); voce(81, { riverbero: 60, volume: 84 }).scala(1000, 'e5 g#5 b5 e6 b5 g#5 e5 g#5 b5 e6', 110, 140, 96)
  }, { livello: FESTA }),
}
