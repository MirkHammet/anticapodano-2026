// Dalla notazione scritta in brani.mjs ed effetti.mjs ai file MIDI. Nessuna libreria: note, accordi, giri di basso e batteria diventano eventi, e gli eventi byte.

const PPQ = 480
const SEMITONI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
/** "c4" = 60, il do centrale. */
export function altezza(n) {
  const m = /^([a-g])([#b]?)(-?\d)$/.exec(n)
  if (!m) throw new Error(`Nota sconosciuta: ${n}`)
  return SEMITONI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1)
}

const QUALITA = {
  '': [0, 4, 7], 5: [0, 7], 6: [0, 4, 7, 9], 7: [0, 4, 7, 10], 9: [0, 4, 7, 10, 14], 13: [0, 4, 10, 14, 21], maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], add9: [0, 4, 7, 14],
  m: [0, 3, 7], m6: [0, 3, 7, 9], m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15],
}
/** "Am7", "C/G": fondamentale, basso e intervalli. */
export function accordo(nome) {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(nome)
  if (!m || !QUALITA[m[3]]) throw new Error(`Accordo sconosciuto: ${nome}`)
  const pc = (l, s) => (SEMITONI[l.toLowerCase()] + (s === '#' ? 1 : s === 'b' ? -1 : 0) + 12) % 12
  const radice = pc(m[1], m[2])
  return { nome, radice, basso: m[4] ? pc(m[4], m[5]) : radice, note: QUALITA[m[3]].map((i) => radice + i), gradi: QUALITA[m[3]] }
}

/** Caso ripetibile: ogni giro dello strumento scrive gli stessi byte. */
const dado = (seme) => () => { seme = (seme * 16807) % 2147483647; return seme / 2147483647 }

export const BATTERIA = {
  cassa: 36, cassa2: 35, bordo: 37, rullante: 38, mani: 39, rullante2: 40, hat: 42, pedale: 44, aperto: 46, timpano1: 41, timpano2: 45, timpano3: 48, timpano4: 50, piatto: 49, piatto2: 57, splash: 55, ride: 51, campana: 53,
  tamburello: 54, campanaccio: 56, bongo1: 60, bongo2: 61, conga1: 62, conga2: 63, conga3: 64, agogo1: 67, agogo2: 68, cabasa: 69, maracas: 70, guiro1: 73, guiro2: 74, clave: 75, legno1: 76, legno2: 77, triangolo1: 80, triangolo2: 81,
}
const FORZA = { x: 88, X: 112, o: 58, ',': 40 }

class Traccia {
  constructor(brano, nome, { programma = 0, canale, volume = 96, pan = 64, riverbero = 40, coro = 0, vel = 0, umano = 5, legato = 0.92 }) {
    Object.assign(this, { brano, nome, programma, canale, volume, pan, riverbero, coro, vel, umano, legato })
    this.eventi = []
    this.voce = null
  }
  /** Una nota, in passi (anche frazioni) dall'inizio del brano. `scivola` = attacca un semitono sotto e sale. */
  nota(passo, alta, lunga, vel = 88, { scivola = 0 } = {}) {
    const { brano, umano } = this
    const caso = () => (brano.caso() * 2 - 1) * umano
    const da = Math.max(0, Math.round(brano.tick(passo) + caso()))
    const a = Math.max(da + 12, Math.round(brano.tick(passo + lunga * this.legato)))
    const v = Math.max(1, Math.min(127, Math.round(vel + this.vel + caso() * 0.9)))
    this.eventi.push([da, 0x90, alta, v], [a, 0x80, alta, 0])
    if (scivola) for (let i = 0; i <= 6; i++) this.piega(da + i * 14, -scivola * (1 - i / 6))
    this.fine = Math.max(this.fine ?? 0, a)
  }
  /** Semitoni, con l'escursione normale di due. */
  piega(tick, semitoni) {
    const v = Math.max(0, Math.min(16383, Math.round(8192 + (semitoni / 2) * 8191)))
    this.eventi.push([tick, 0xe0, v & 127, v >> 7])
  }
  /** Vibrato e volume espressivo: controllo MIDI a un certo passo. */
  controllo(passo, quale, valore) { this.eventi.push([Math.round(this.brano.tick(passo)), 0xb0, quale, Math.round(valore)]) }
  cresce(da, a, prima, dopo) { for (let i = 0; i <= 24; i++) this.controllo(da + ((a - da) * i) / 24, 11, prima + ((dopo - prima) * i) / 24) }

  /**
   * Melodia scritta nota per nota: "e5:4 g5:2 r:2 | ~:4 a4+c5:12". Il numero sono i passi, "r" una pausa, "~" allunga la nota di prima, "+" note insieme,
   * "^" in fondo scivola da sotto, "!" accento. Ogni battuta deve tornare, se no è un errore di scrittura.
   */
  melodia(battuta, testo, { ottava = 0, vel = 92, terza = null, vibrato = false } = {}) {
    const { passi } = this.brano
    let p = battuta * passi
    testo.trim().split('|').forEach((riga, i) => {
      const inizio = p
      for (const pezzo of riga.trim().split(/\s+/)) {
        const m = /^(.+?):(\d+)([\^!]*)$/.exec(pezzo)
        if (!m) throw new Error(`${this.nome}: non si legge "${pezzo}"`)
        const lunga = Number(m[2])
        if (m[1] === '~') this.allunga(lunga)
        else if (m[1] !== 'r') for (const n of m[1].split('+')) {
          const alta = altezza(n) + ottava * 12
          this.nota(p, alta, lunga, vel + (m[3].includes('!') ? 16 : 0), { scivola: m[3].includes('^') ? 1 : 0 })
          if (terza) terza.nota(p, this.sotto(p, alta), lunga, vel - 14)
          if (vibrato && lunga >= passi / 4) { this.controllo(p, 1, 0); this.controllo(p + lunga * 0.35, 1, 45); this.controllo(p + lunga, 1, 0) }
        }
        p += lunga
      }
      if (p - inizio !== passi) throw new Error(`${this.nome}, battuta ${battuta + i + 1}: ${p - inizio} passi invece di ${passi}`)
    })
  }
  allunga(passi) {
    const spento = this.eventi.findLast((e) => e[1] === 0x80)
    spento[0] = Math.round(spento[0] + this.brano.tick(passi) * 1)
  }
  /** La nota dell'accordo subito sotto la melodia, almeno una terza: la seconda voce. */
  sotto(p, alta) {
    const { note } = this.brano.accordoA(p)
    for (let n = alta - 3; n > alta - 10; n--) if (note.some((x) => (x - n) % 12 === 0)) return n
    return alta - 12
  }

  /** Percorre le battute da `da` a `a` (esclusa) leggendo un disegno per battuta; più disegni si alternano. */
  #scorri(da, a, disegni, fai) {
    const { passi } = this.brano
    const lista = [disegni].flat().map((d) => d.replace(/[\s|]/g, ''))
    for (const d of lista) if (d.length !== passi) throw new Error(`${this.nome}: disegno di ${d.length} passi: ${d}`)
    for (let b = da; b < a; b++) {
      const d = lista[(b - da) % lista.length]
      for (let i = 0; i < passi; i++) {
        if (d[i] === '.' || d[i] === '-') continue
        let lunga = 1
        while (d[i + lunga] === '-') lunga++
        fai(b * passi + i, d[i], lunga, b)
      }
    }
  }
  /** Accordi a ritmo: x colpo, X accento, o piano, - tiene, . tace. Le voci si muovono il meno possibile. `quinta` = solo fondamentale e quinta, per le chitarre distorte. */
  ritmo(da, a, disegni, { voci = 3, basso = 55, alto = 76, vel = 0, strappo = 0, quinta = false } = {}) {
    this.#scorri(da, a, disegni, (p, c, lunga) => {
      const x = this.brano.accordoA(p)
      this.voce = disponi(quinta ? { ...x, note: [x.radice, x.radice + 7] } : x, this.voce, voci, basso, alto)
      this.voce.forEach((n, i) => this.nota(p + i * strappo, n, lunga, FORZA[c] + vel - (this.voce.length - 1 - i) * 3))
    })
  }
  /** Un accordo tenuto finché non cambia. */
  tappeto(da, a, { voci = 4, basso = 52, alto = 74, vel = 70 } = {}) {
    const { passi } = this.brano
    for (let p = da * passi; p < a * passi;) {
      const c = this.brano.accordoA(p)
      let fine = p + 1
      while (fine < a * passi && this.brano.accordoA(fine).nome === c.nome && fine - p < passi * 2) fine++
      this.voce = disponi(c, this.voce, voci, basso, alto)
      for (const n of this.voce) this.nota(p, n, fine - p, vel)
      p = fine
    }
  }
  /** Giro di basso per gradi dell'accordo: 1 fondamentale, 3, 5, 7, 8 ottava, 6 sesta, a = semitono sotto la prossima fondamentale, d = tono sopra. Maiuscole/minuscole non contano. */
  basso(da, a, disegni, { ottava = 2, vel = 96 } = {}) {
    const { passi } = this.brano
    const su = (pc) => { const n = pc + 12 * (ottava + 1); return n < 28 ? n + 12 : n > 44 ? n - 12 : n }
    this.#scorri(da, a, disegni, (p, c, lunga) => {
      const x = this.brano.accordoA(p)
      const base = su(x.basso)
      const grado = (g, senza) => x.gradi.find((i) => g.includes(i)) ?? senza
      const dopo = () => su(this.brano.accordoA((Math.floor(p / passi) + 1) * passi).basso)
      const n = { 1: () => base, 3: () => base + grado([3, 4, 5], 4), 5: () => base + grado([7, 6], 7), 6: () => base + 9, 7: () => base + grado([10, 11, 9], 10), 8: () => base + 12, a: () => dopo() - 1, d: () => dopo() + 2, 4: () => base + 5 }[c]
      if (!n) throw new Error(`${this.nome}: grado ${c}`)
      this.nota(p, n(), lunga, vel + (p % passi === 0 ? 8 : 0))
    })
  }
  /** Arpeggio: le cifre sono le note dell'accordo dal basso in su, oltre le sue tre o quattro si sale d'ottava. */
  arpeggio(da, a, disegni, { ottava = 4, vel = 78 } = {}) {
    this.#scorri(da, a, disegni, (p, c, lunga) => {
      const { radice, gradi } = this.brano.accordoA(p)
      const g = gradi.map((x) => x % 12).sort((x, y) => x - y), i = parseInt(c, 16)
      this.nota(p, radice + 12 * (ottava + 1) + g[i % g.length] + 12 * Math.floor(i / g.length), lunga, vel + (p % 4 === 0 ? 8 : 0))
    })
  }
  /** Batteria: un disegno per pezzo. */
  batti(da, a, pezzi, { vel = 0 } = {}) {
    for (const [pezzo, disegni] of Object.entries(pezzi)) {
      if (!BATTERIA[pezzo]) throw new Error(`Batteria: ${pezzo}`)
      this.#scorri(da, a, disegni, (p, c) => this.nota(p, BATTERIA[pezzo], 1, FORZA[c] + vel))
    }
  }
}

/** Le voci dell'accordo nel registro dato, vicine a quelle di prima. */
function disponi(c, prima, quante, basso, alto) {
  // Se le note sono più delle voci si lascia la fondamentale al basso, poi la quinta.
  let pcs = [...new Set(c.note.map((n) => n % 12))]
  if (pcs.length > quante) pcs = pcs.filter((n) => n !== c.radice)
  if (pcs.length > quante) pcs = pcs.filter((n) => n !== (c.radice + 7) % 12)
  pcs = pcs.slice(0, quante)
  const pronte = []
  for (let base = basso; base + 3 < alto; base++) {
    if (!pcs.includes(base % 12)) continue
    const v = [base]
    for (let n = base + 1; v.length < Math.max(quante, pcs.length) && n <= alto; n++) if (pcs.includes(n % 12)) v.push(n)
    if (v.length >= Math.min(quante, pcs.length)) pronte.push(v)
  }
  const centro = (basso + alto) / 2
  const costo = (v) => (prima ? v.reduce((s, n, i) => s + Math.abs(n - (prima[i] ?? prima.at(-1))), 0) : 0) + Math.abs(v.reduce((s, n) => s + n, 0) / v.length - centro) * (prima ? 0.25 : 1)
  return pronte.sort((x, y) => costo(x) - costo(y))[0]
}

class Brano {
  /** @param accordi una voce per battuta; due accordi separati da spazio si dividono la battuta. Si ripetono fino alla fine. */
  constructor({ bpm, battute, accordi = ['C'], passi = 16, perTempo = 4, swing = 0, seme = 7 }) {
    Object.assign(this, { bpm, battute, passi, perTempo, swing, caso: dado(seme) })
    this.accordi = Array.from({ length: battute }, (_, i) => accordi[i % accordi.length].split(' ').map(accordo))
    this.tracce = []
  }
  /** Con lo swing le note sul levare arrivano un po' dopo. */
  tick(passo) {
    const intero = Math.floor(passo)
    const levare = this.swing && intero % 4 === 2 ? this.swing : this.swing && intero % 2 === 1 ? this.swing / 2 : 0
    return ((passo + levare) * PPQ) / this.perTempo
  }
  accordoA(passo) {
    const b = this.accordi[Math.floor(passo / this.passi) % this.battute]
    return b[Math.floor(((passo % this.passi) / this.passi) * b.length)]
  }
  traccia(nome, come = {}) {
    const usati = this.tracce.filter((t) => t.canale !== 9).length
    const t = new Traccia(this, nome, { canale: usati < 9 ? usati : usati + 1, ...come })
    this.tracce.push(t)
    return t
  }
  batteria(nome = 'batteria', come = {}) { return this.traccia(nome, { canale: 9, umano: 3, ...come }) }
  get durata() { return (this.battute * this.passi * PPQ * Math.round(60e6 / this.bpm)) / this.perTempo / PPQ / 1e6 }
  /** @param solo se c'è, tace tutto il resto: serve a misurare il peso di ogni strumento. */
  midi(titolo, solo = null) { return scrivi(titolo, this.bpm, this.tracce.filter((t) => !solo || t.nome === solo), Math.round((this.battute * this.passi * PPQ) / this.perTempo)) }
}
export const brano = (come, compone) => { const b = new Brano(come); compone(b); return b }

/** Un effetto si scrive in millesimi di secondo, senza battute né caso. */
export function effetto(ms, compone, extra = {}) {
  const b = new Brano({ bpm: 125, battute: 1, passi: ms, perTempo: 480 })
  const voce = (programma, come = {}) => {
    const t = b.traccia(`v${b.tracce.length}`, { programma, umano: 0, legato: 1, ...come })
    /** Note insieme ("c4 e4") o una sola, da `da` ms, lunghe `lunga` ms. */
    t.suona = (da, note, lunga, vel = 100, altro) => { for (const n of String(note).split(' ')) t.nota(da, /^\d+$/.test(n) ? Number(n) : altezza(n), lunga, vel, altro) }
    /** Una dopo l'altra, ogni `passo` ms. */
    t.scala = (da, note, passo, lunga, vel = 100, cresce = 0) => note.split(' ').forEach((n, i) => t.suona(da + i * passo, n.replaceAll('+', ' '), lunga, vel + i * cresce))
    return t
  }
  const tamburi = (kit = 0, come = {}) => {
    const t = voce(kit, { canale: 9, ...come })
    t.colpo = (da, pezzo, vel = 100) => t.nota(da, BATTERIA[pezzo], 200, vel)
    return t
  }
  compone({ voce, tamburi })
  return Object.assign(b, extra)
}

// ---------- byte
const vlq = (n) => { const o = [n & 127]; while (n >>= 7) o.unshift((n & 127) | 128); return o }
const testo = (tipo, s) => { const b = [...Buffer.from(s, 'utf8')]; return [0xff, tipo, ...vlq(b.length), ...b] }
const pezzo = (dati) => [0x4d, 0x54, 0x72, 0x6b, ...[24, 16, 8, 0].map((s) => (dati.length >>> s) & 255), ...dati]
/** Spegnimenti prima, poi comandi, poi accensioni: due note uguali di fila non si mangiano. */
const ordine = (e) => (e[1] === 0x80 ? 0 : e[1] === 0x90 ? 2 : 1)
function scrivi(titolo, bpm, tracce, fine) {
  const tempo = Math.round(60e6 / bpm)
  const testa = pezzo([0, ...testo(3, titolo), 0, ...testo(2, 'Anticapodano 2026, musica originale'), 0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255, ...vlq(fine), 0xff, 0x2f, 0])
  const pezzi = tracce.map((t) => {
    const c = t.canale
    const dati = [0, ...testo(3, t.nome), 0, 0xc0 | c, t.programma, ...[[7, t.volume], [10, t.pan], [91, t.riverbero], [93, t.coro], [11, 127]].flatMap(([k, v]) => [0, 0xb0 | c, k, v])]
    let prima = 0
    for (const [quando, tipo, x, y] of t.eventi.map((e, i) => [...e, i]).sort((a, b) => a[0] - b[0] || ordine(a) - ordine(b) || a[4] - b[4])) {
      dati.push(...vlq(quando - prima), tipo | c, x, y)
      prima = quando
    }
    return pezzo([...dati, 0, 0xff, 0x2f, 0])
  })
  return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, (pezzi.length + 1) >> 8, (pezzi.length + 1) & 255, PPQ >> 8, PPQ & 255, ...testa, ...pezzi.flat()])
}
