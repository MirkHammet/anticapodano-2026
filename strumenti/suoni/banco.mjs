// Dal banco General MIDI intero (FluidR3_GM.sf2, 148 MB, lo stesso degli estratti dello Squizz) tiene solo le registrazioni che i nostri MIDI fanno suonare.
// Il formato è SoundFont 2 (https://www.synthfont.com/sfspec24.pdf); con le registrazioni compresse in Ogg Vorbis diventa SF3, quello di MuseScore: dieci volte più piccolo.

const MISURA = { phdr: 38, pbag: 4, pmod: 10, pgen: 4, inst: 22, ibag: 4, imod: 10, igen: 4, shdr: 46 }
const G = { strumento: 41, tasti: 43, forza: 44, attenuazione: 48, campione: 53 }
/** Di ciò che c'è scritto nel banco FluidSynth applica quattro decimi, come le schede EMU: un'unità vale 0,04 dB. */
const UNITA_DB = 0.04

/** Le note di un MIDI scritto da noi: "banco:programma" → insieme di "tasto,forza". */
export function note(midi, usate = new Map()) {
  const programma = Array(16).fill(0)
  const v = new DataView(midi.buffer, midi.byteOffset, midi.byteLength)
  for (let p = 14; p < midi.length;) {
    const fine = p + 8 + v.getUint32(p + 4)
    for (p += 8; p < fine;) {
      while (midi[p++] & 128);
      const tipo = midi[p++], canale = tipo & 15
      if (tipo === 0xff) { p++; let n = 0, b; do { b = midi[p++]; n = (n << 7) | (b & 127) } while (b & 128); p += n; continue }
      if (tipo >> 4 === 0xc) { programma[canale] = midi[p++]; continue }
      if (tipo >> 4 === 9 && midi[p + 1]) {
        const chiave = `${canale === 9 ? 128 : 0}:${programma[canale]}`
        if (!usate.has(chiave)) usate.set(chiave, new Set())
        usate.get(chiave).add(`${midi[p]},${midi[p + 1]}`)
      }
      p += 2
    }
  }
  return usate
}

/** Chi comprime può perdere per strada gli ultimi campioni, e un giro che finisce oltre la fine stona: in fondo si aggiunge un margine, che continua il giro (o tace, nei suoni che si spengono da soli). */
function conMargine(onda, da, a) {
  const giro = da > 8 && a > da ? a - da : 0
  const lunga = new Int16Array(onda.length + 2_048)
  lunga.set(onda)
  if (giro) for (let i = onda.length; i < lunga.length; i++) lunga[i] = lunga[i - giro]
  return lunga
}

/** @param comprimi (campioni a 16 bit, frequenza) → byte Ogg Vorbis. Senza, le registrazioni restano com'erano. */
export function riduci(sf2, usate, comprimi = null) {
  const v = new DataView(sf2.buffer, sf2.byteOffset, sf2.byteLength)
  const nome = (p) => String.fromCharCode(...sf2.subarray(p, p + 4))
  const pezzi = {}
  for (let p = 12; p < sf2.length;) {
    const n = v.getUint32(p + 4, true), lista = nome(p + 8)
    for (let q = p + 12; q < p + 8 + n;) { const m = v.getUint32(q + 4, true); pezzi[nome(q)] = [q + 8, m]; q += 8 + m + (m & 1) }
    if (!['INFO', 'sdta', 'pdta'].includes(lista)) throw new Error(`Pezzo inatteso: ${lista}`)
    p += 8 + n + (n & 1)
  }
  const righe = (t) => { const [da, n] = pezzi[t]; return Array.from({ length: n / MISURA[t] }, (_, i) => sf2.subarray(da + i * MISURA[t], da + (i + 1) * MISURA[t])) }
  const [phdr, pbag, pmod, pgen, inst, ibag, imod, igen, shdr] = Object.keys(MISURA).map(righe)
  const u16 = (r, i) => r[i] | (r[i + 1] << 8)
  /** Le zone di uno strumento o di un preset, coi loro generatori e modulatori. */
  const zone = (testa, indice, bag, gen, mod, posto) => {
    const z = []
    for (let b = u16(testa[indice], posto); b < u16(testa[indice + 1], posto); b++) z.push({ gen: gen.slice(u16(bag[b], 0), u16(bag[b + 1], 0)), mod: mod.slice(u16(bag[b], 2), u16(bag[b + 1], 2)) })
    return z
  }
  const valore = (z, quale) => z.gen.find((g) => u16(g, 0) === quale)
  const dentro = (z, note) => {
    const [t, f] = [valore(z, G.tasti), valore(z, G.forza)]
    return [...note].filter((x) => { const [k, w] = x.split(',').map(Number); return (!t || (k >= t[2] && k <= t[3])) && (!f || (w >= f[2] && w <= f[3])) })
  }

  const perStrumento = new Map()
  const preset = []
  for (const [chiave, suonate] of usate) {
    const [banco, programma] = chiave.split(':').map(Number)
    const i = phdr.findIndex((r, n) => n < phdr.length - 1 && u16(r, 20) === programma && u16(r, 22) === banco)
    if (i < 0) throw new Error(`Nel banco manca ${chiave}`)
    const tenute = zone(phdr, i, pbag, pgen, pmod, 24).filter((z) => {
      const s = valore(z, G.strumento)
      if (!s) return true
      const mie = dentro(z, suonate)
      if (!mie.length) return false
      const n = u16(s, 2)
      if (!perStrumento.has(n)) perStrumento.set(n, new Set())
      mie.forEach((x) => perStrumento.get(n).add(x))
      return true
    })
    preset.push({ testa: phdr[i], zone: tenute, ordine: banco * 1000 + programma })
  }
  preset.sort((a, b) => a.ordine - b.ordine)
  const strumenti = [...perStrumento].sort((a, b) => a[0] - b[0]).map(([n, suonate]) => ({ n, testa: inst[n], zone: zone(inst, n, ibag, igen, imod, 20).filter((z) => !valore(z, G.campione) || dentro(z, suonate).length) }))
  const campioni = [...new Set(strumenti.flatMap((s) => s.zone.map((z) => valore(z, G.campione)).filter(Boolean).map((g) => u16(g, 2))))].sort((a, b) => a - b)

  const [audio] = pezzi.smpl
  const onda = (n) => { const r = Buffer.from(shdr[n]); return sf2.subarray(audio + r.readUInt32LE(20) * 2, audio + r.readUInt32LE(24) * 2) }
  // FluidSynth porta al massimo ogni registrazione compressa: si toglie altrettanto, e i volumi restano quelli dell'originale.
  if (comprimi) for (const s of strumenti) {
    const base = s.zone[0] && !valore(s.zone[0], G.campione) ? valore(s.zone[0], G.attenuazione) : null
    s.zone = s.zone.map((z) => {
      const c = valore(z, G.campione)
      if (!c) return z
      const picco = new Int16Array(Uint8Array.from(onda(u16(c, 2))).buffer).reduce((m, x) => Math.max(m, Math.abs(x)), 1)
      const mia = valore(z, G.attenuazione) ?? base
      const g = Buffer.alloc(4)
      g.writeUInt16LE(G.attenuazione, 0)
      g.writeInt16LE((mia ? Buffer.from(mia).readInt16LE(2) : 0) + Math.round((-20 * Math.log10(picco / 32_768)) / UNITA_DB), 2)
      return { ...z, gen: [...z.gen.filter((x) => u16(x, 0) !== G.attenuazione && x !== c), g, c] }
    })
  }

  // ---------- si riscrive tutto coi numeri nuovi
  const scrivi = (f) => { const b = Buffer.alloc(f.length); f.forEach((x, i) => { b[i] = x }); return b }
  const copia = (r, cambi) => { const b = Buffer.from(r); for (const [p, n, x] of cambi) n === 4 ? b.writeUInt32LE(x, p) : b.writeUInt16LE(x, p); return b }
  const tavola = (cose, posto, quale, nuovo) => {
    const teste = [], bag = [], gen = [], mod = []
    for (const c of cose) {
      teste.push(copia(c.testa, [[posto, 2, bag.length]]))
      for (const z of c.zone) {
        bag.push(scrivi([gen.length & 255, gen.length >> 8, mod.length & 255, mod.length >> 8]))
        for (const g of z.gen) gen.push(u16(g, 0) === quale ? copia(g, [[2, 2, nuovo(u16(g, 2))]]) : Buffer.from(g))
        mod.push(...z.mod.map((m) => Buffer.from(m)))
      }
    }
    return { teste: [...teste, null].map((t, i, tutte) => t ?? Buffer.alloc(tutte[0].length)), fineBag: bag.length, bag: [...bag, scrivi([gen.length & 255, gen.length >> 8, mod.length & 255, mod.length >> 8])], gen: [...gen, Buffer.alloc(4)], mod: [...mod, Buffer.alloc(10)] }
  }
  const P = tavola(preset, 24, G.strumento, (n) => strumenti.findIndex((s) => s.n === n))
  P.teste.at(-1).write('EOP'); P.teste.at(-1).writeUInt16LE(P.fineBag, 24)
  const I = tavola(strumenti, 20, G.campione, (n) => campioni.indexOf(n))
  I.teste.at(-1).write('EOI'); I.teste.at(-1).writeUInt16LE(I.fineBag, 20)

  const onde = [], schede = []
  let posto = 0
  for (const n of campioni) {
    const r = Buffer.from(shdr[n]), da = r.readUInt32LE(20), a = r.readUInt32LE(24)
    const ogg = comprimi?.(conMargine(new Int16Array(Uint8Array.from(onda(n)).buffer), r.readUInt32LE(28) - da, r.readUInt32LE(32) - da), r.readUInt32LE(36))
    onde.push(ogg ?? onda(n), Buffer.alloc(ogg ? 0 : 92))
    // Compresse: inizio e fine contano i byte, il giro conta i campioni da zero.
    if (ogg) { r.writeUInt32LE(posto, 20); r.writeUInt32LE(posto + ogg.length, 24); for (const p of [28, 32]) r.writeUInt32LE(r.readUInt32LE(p) - da, p) }
    else for (const p of [20, 24, 28, 32]) r.writeUInt32LE(r.readUInt32LE(p) - da + posto, p)
    const gemello = campioni.indexOf(r.readUInt16LE(42))
    if (r.readUInt16LE(44) !== 1) { r.writeUInt16LE(Math.max(0, gemello), 42); if (gemello < 0) r.writeUInt16LE(1, 44) }
    if (ogg) r.writeUInt16LE(r.readUInt16LE(44) | 16, 44)
    schede.push(r)
    posto += ogg ? ogg.length : a - da + 46
  }
  schede.push(Buffer.alloc(46)); schede.at(-1).write('EOS')

  const pezzo = (id, dati) => { const d = Buffer.concat([dati].flat()); const t = Buffer.alloc(8); t.write(id); t.writeUInt32LE(d.length, 4); return Buffer.concat([t, d, Buffer.alloc(d.length & 1)]) }
  const lista = (id, tipo, dentro) => pezzo(id, [Buffer.from(tipo), ...dentro])
  const scritta = (id, s) => pezzo(id, Buffer.from(s + (s.length % 2 ? '\0' : '\0\0')))
  const versione = Buffer.from([comprimi ? 3 : 2, 0, 1, 0])
  return lista('RIFF', 'sfbk', [
    lista('LIST', 'INFO', [pezzo('ifil', versione), scritta('isng', 'EMU8000'), scritta('INAM', 'FluidR3 GM, estratto per Anticapodano 2026'), scritta('ICOP', 'Copyright (c) 2000-2002, 2008 Frank Wen. MIT license')]),
    lista('LIST', 'sdta', [pezzo('smpl', onde)]),
    lista('LIST', 'pdta', [pezzo('phdr', P.teste), pezzo('pbag', P.bag), pezzo('pmod', P.mod), pezzo('pgen', P.gen), pezzo('inst', I.teste), pezzo('ibag', I.bag), pezzo('imod', I.mod), pezzo('igen', I.gen), pezzo('shdr', schede)]),
  ])
}
