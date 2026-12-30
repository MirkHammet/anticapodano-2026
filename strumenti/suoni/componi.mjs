// Scrive i suoni della TV in src/tv/suoni/: un MIDI per brano e per effetto, il banco di strumenti ridotto e il catalogo coi volumi.
// Le musiche si cambiano in brani.mjs e gli effetti in effetti.mjs; poi si rilancia questo, dalla cartella del repository (circa mezzo minuto):
//   node strumenti/suoni/componi.mjs /percorso/FluidR3_GM.sf2 [cartella dove salvare anche i WAV, per ascoltarli]
// Il banco intero è quello degli estratti dello Squizz (pacchetto Debian fluid-soundfont-gm): 148 MB, fuori dal repository.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { createOggEncoder } from 'wasm-media-encoders'
import { BRANI } from './brani.mjs'
import { EFFETTI } from './effetti.mjs'
import { note, riduci } from './banco.mjs'
import { volume } from './misure.mjs'
import { FREQUENZA, accordaSynth, rendi } from '../../src/tv/suoni/rendi.ts'

const FONTE = '74594e8f4250680adf590507a306655a299935343583256f3b722c48a1bc1cb0'
/** I brani come gli estratti dello Squizz. Il picco resta sotto il massimo: sopra, il suono si sporca. */
const BRANO_LUFS = -16.5, PICCO = 0.89
const DOVE = new URL('../../src/tv/suoni/', import.meta.url).pathname

const [intero, ascolto] = process.argv.slice(2)
if (!intero) { console.error('Manca il banco: node strumenti/suoni/componi.mjs /percorso/FluidR3_GM.sf2 [cartella dei WAV]'); process.exit(1) }
const sf2 = readFileSync(intero)
if (createHash('sha256').update(sf2).digest('hex') !== FONTE) { console.error('Questo banco non è FluidR3_GM.sf2 degli estratti: i suoni sarebbero diversi.'); process.exit(1) }

const require = createRequire(import.meta.url)
const { Synthesizer, waitForReady, disableLogging } = require('js-synthesizer')
Synthesizer.initializeWithFluidSynthModule(require('js-synthesizer/libfluidsynth'))
await waitForReady()
disableLogging()

const tutti = [...Object.entries(BRANI).map(([nome, f]) => ({ nome, brano: true, pezzo: f() })), ...Object.entries(EFFETTI).map(([nome, f]) => ({ nome, brano: false, pezzo: f() }))]
for (const nome of Object.keys(EFFETTI)) if (BRANI[nome]) throw new Error(`Un brano e un effetto si chiamano tutti e due ${nome}`)
mkdirSync(join(DOVE, 'midi'), { recursive: true })
for (const f of readdirSync(join(DOVE, 'midi'))) if (f.endsWith('.mid')) rmSync(join(DOVE, 'midi', f))
const usate = new Map()
for (const t of tutti) {
  t.midi = t.pezzo.midi(t.nome)
  note(t.midi, usate)
  writeFileSync(join(DOVE, 'midi', `${t.nome}.mid`), t.midi)
}

const ogg = await createOggEncoder()
const comprimi = (campioni, frequenza) => {
  ogg.configure({ sampleRate: frequenza, channels: 1, vbrQuality: 4 })
  const x = Float32Array.from(campioni, (v) => v / 32_768), fuori = []
  for (let i = 0; i < x.length; i += 65_536) fuori.push(Buffer.from(ogg.encode([x.subarray(i, i + 65_536)])))
  fuori.push(Buffer.from(ogg.finalize()))
  return Buffer.concat(fuori)
}
const banco = riduci(sf2, usate, comprimi)
writeFileSync(join(DOVE, 'strumenti.sf3'), banco)
console.log(`banco: ${(banco.length / 1e6).toFixed(1)} MB, ${usate.size} strumenti`)

const wav = (lati, guadagno) => {
  const n = lati[0].length, b = Buffer.alloc(44 + n * 4)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22)
  b.writeUInt32LE(FREQUENZA, 24); b.writeUInt32LE(FREQUENZA * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40)
  for (let i = 0; i < n; i++) for (const c of [0, 1]) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, lati[c][i] * guadagno)) * 32_767), 44 + i * 4 + c * 2)
  return b
}
if (ascolto) mkdirSync(ascolto, { recursive: true })
const memoria = (u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)
const synth = await accordaSynth(Synthesizer, memoria(banco))
const catalogo = { brani: {}, effetti: {} }
for (const t of tutti) {
  const da = Date.now()
  const lati = await rendi(synth, memoria(t.midi), t.pezzo.durata, t.brano)
  const { tutto, momento, picco } = volume(lati)
  const vuole = t.brano ? BRANO_LUFS - tutto : t.pezzo.livello - momento
  const guadagno = Math.min(10 ** (vuole / 20), PICCO / picco)
  catalogo[t.brano ? 'brani' : 'effetti'][t.nome] = { durata: Math.round(t.pezzo.durata * 1000) / 1000, guadagno: Math.round(guadagno * 1000) / 1000 }
  const db = 20 * Math.log10(guadagno)
  console.log(`${t.nome.padEnd(12)} ${t.pezzo.durata.toFixed(1).padStart(6)} s  volume ${((t.brano ? tutto : momento) + db).toFixed(1).padStart(6)} (voluto ${t.brano ? BRANO_LUFS : t.pezzo.livello})  picco ${(20 * Math.log10(picco * guadagno)).toFixed(1).padStart(6)}  guadagno ${db.toFixed(1)} dB  ${Date.now() - da} ms`)
  if (ascolto) writeFileSync(join(ascolto, `${t.brano ? 'brano' : 'effetto'}-${t.nome}.wav`), wav(lati, guadagno))
}
writeFileSync(join(DOVE, 'catalogo.json'), `${JSON.stringify(catalogo, null, 1)}\n`)
process.exit(0)
