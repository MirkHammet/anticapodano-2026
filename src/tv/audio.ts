import { assumi, type Effetto } from '../comune/suono'
import catalogo from './suoni/catalogo.json'
import banco from './suoni/strumenti.sf3?url'
import { FREQUENZA } from './suoni/rendi'
import type { Fatto, Lavoro } from './suoni/operaio'

// Soundtrack ed effetti della TV. Sono MIDI originali (strumenti/suoni/) suonati sul momento da un operaio, con gli strumenti degli estratti dello Squizz.
//   soundtrack → abbassa ┐
//                effetti ┴→ generale → limite → casse
// Spotify, gli estratti dello Squizz e Fotten hanno la loro strada: il volume generale lo applica chi li comanda.

const MIDI = import.meta.glob<string>('./suoni/midi/*.mid', { eager: true, query: '?url', import: 'default' })
const EFFETTI = catalogo.effetti
const BRANI: Record<string, { durata: number; guadagno: number }> = catalogo.brani

/** Chi ha più peso ferma chi ne ha meno e non se ne fa coprire: un annuncio sopra lo stacchetto, non insieme. Senza peso (ticchettii, monete) si somma a tutto. */
const PESO: Partial<Record<Effetto, number>> = {
  stacco: 1, domanda: 2, lotto: 2, sfida: 2, anno: 2, leva: 2, bene: 2, male: 2, jackpot: 2, giusta: 2, nessuno: 2,
  aggiudicato: 3, esatto: 3, campione: 3, casella: 3, premio: 3, missione: 3, pezzo: 3, foil: 3, vincitore: 3, annuncio: 3, promemoria: 3, mezzanotte: 4,
}
/** Il conto alla rovescia si deve sentire anche se i suoni veri non sono arrivati. */
const RISERVA: Partial<Record<Effetto, [frequenza: number, durata: number]>> = { secondo: [880, 0.12], mezzanotte: [1320, 1.2] }
/** Mentre un effetto pesante suona, la soundtrack scende a tanto. */
const SOTTO = 0.35
const ENTRA_S = 1.2, ESCE_S = 0.5, TAGLIA_S = 0.12
/** Lo stesso ticchettio più fitto di così diventa un ronzio. */
const FITTO_S = 0.03
const RIPROVA_MS = 15_000
/** Un brano pesa circa 25 MB in memoria: si tengono quello in onda, quello che arriva e uno dei vecchi. */
const BRANI_TENUTI = 3

export type Regolazioni = {
  /** Da 0 a 1. */
  generale: number
  /** Volume della soundtrack, da 0 a 1. */
  volume: number
  effetti: boolean
  /** Il modulo di cui suona la soundtrack, o null. */
  colonna: string | null
  /** Schermo e audio sono di qualcun altro. */
  zitta: boolean
}
let voluto: Regolazioni = { generale: 1, volume: 0.5, effetti: true, colonna: null, zitta: false }

type Mixer = { contesto: AudioContext; generale: GainNode; abbassa: GainNode; colonna: GainNode; effetti: GainNode; operaio: Worker | null }
let mixer: Mixer | null = null
const pronti = new Map<string, AudioBuffer>()
const chiesti = new Set<string>()
const silenzi = { tutto: 0, colonna: 0 }
let inOnda: { nome: string; nodo: AudioBufferSourceNode; uscita: GainNode; dal: number } | null = null
/** Dove riprendere un brano interrotto: tra una domanda musicale e l'altra non si ricomincia da capo. */
const riprendi = new Map<string, number>()
const suonano = new Set<{ nodo: AudioBufferSourceNode; uscita: GainNode; peso: number; fine: number }>()
const ultimo = new Map<Effetto, number>()
/** Un brano che si sta spegnendo copre ancora per mezzo secondo: l'esito della domanda aspetta che abbia finito. */
const ASPETTA_S = 1
let attende: { nome: Effetto; fino: number } | null = null

/** Va chiamata dentro un tocco o un clic, altrimenti il browser tiene l'audio spento. */
export function accendiAudio() {
  try {
    mixer ??= monta()
    mixer.contesto.resume().catch(() => undefined)
    // Prima gli effetti, che servono subito: tutti insieme sono circa un secondo di lavoro.
    for (const nome of Object.keys(EFFETTI)) prepara(nome)
    aggiorna()
  } catch { /* senza audio la serata va avanti lo stesso */ }
}

function monta(): Mixer {
  const contesto = new AudioContext({ sampleRate: FREQUENZA })
  const [generale, abbassa, colonna, effetti] = [0, 0, 0, 0].map(() => contesto.createGain())
  const limite = contesto.createDynamicsCompressor()
  limite.threshold.value = -2; limite.knee.value = 0; limite.ratio.value = 20; limite.attack.value = 0.002; limite.release.value = 0.12
  colonna.connect(abbassa).connect(generale)
  effetti.connect(generale)
  generale.connect(limite).connect(contesto.destination)
  generale.gain.value = voluto.generale
  colonna.gain.value = voluto.volume
  let operaio: Worker | null = null
  try {
    operaio = new Worker(new URL('./suoni/operaio.ts', import.meta.url), { type: 'module' })
    operaio.onmessage = ({ data }: MessageEvent<Fatto>) => arriva(data)
    operaio.postMessage({ banco: new URL(banco, location.href).href } satisfies Lavoro)
  } catch { /* resta il conto alla rovescia di riserva */ }
  return { contesto, generale, abbassa, colonna, effetti, operaio }
}

function prepara(nome: string) {
  const midi = MIDI[`./suoni/midi/${nome}.mid`]
  const pezzo = BRANI[nome] ?? EFFETTI[nome as Effetto]
  if (!mixer?.operaio || !midi || !pezzo || pronti.has(nome) || chiesti.has(nome)) return
  chiesti.add(nome)
  mixer.operaio.postMessage({ nome, midi: new URL(midi, location.href).href, durata: pezzo.durata, tondo: nome in BRANI } satisfies Lavoro)
}

function arriva({ nome, lati }: Fatto) {
  if (!mixer) return
  if (!lati) { window.setTimeout(() => { chiesti.delete(nome); if (nome in EFFETTI || voluto.colonna === nome) prepara(nome) }, RIPROVA_MS); return }
  chiesti.delete(nome)
  const suono = mixer.contesto.createBuffer(2, lati[0].length, FREQUENZA)
  lati.forEach((l, i) => suono.copyToChannel(l, i))
  pronti.set(nome, suono)
  if (nome in BRANI) {
    const vecchi = [...pronti.keys()].filter((n) => n in BRANI && ![nome, inOnda?.nome, voluto.colonna].includes(n))
    for (const n of vecchi.slice(0, Math.max(0, vecchi.length + 2 - BRANI_TENUTI))) pronti.delete(n)
  }
  aggiorna()
}

/** Porta un volume dove deve stare senza scatti. */
function sfuma(v: AudioParam, a: number, in_s: number) {
  const ora = mixer!.contesto.currentTime
  v.cancelScheduledValues(ora)
  v.setValueAtTime(v.value, ora)
  v.linearRampToValueAtTime(a, ora + in_s)
}

const muto = () => voluto.zitta || silenzi.tutto > 0

/** Mette d'accordo ciò che suona con ciò che si vuole. Si può chiamare quante volte si vuole. */
function aggiorna() {
  if (!mixer) return
  const { contesto, generale, colonna } = mixer
  sfuma(generale.gain, voluto.generale, 0.1)
  sfuma(colonna.gain, voluto.volume, 0.1)
  if (muto() || !voluto.effetti) for (const s of [...suonano]) taglia(s)
  const deve = muto() || silenzi.colonna > 0 ? null : voluto.colonna
  if (deve) prepara(deve)
  if (inOnda && inOnda.nome !== deve) {
    const { nome, nodo, uscita, dal } = inOnda
    riprendi.set(nome, (contesto.currentTime - dal) % BRANI[nome].durata)
    sfuma(uscita.gain, 0, ESCE_S)
    nodo.stop(contesto.currentTime + ESCE_S)
    inOnda = null
  }
  const suono = deve && !inOnda && pronti.get(deve)
  if (!deve || !suono) return
  const da = riprendi.get(deve) ?? 0
  const nodo = contesto.createBufferSource(), uscita = contesto.createGain()
  nodo.buffer = suono
  nodo.loop = true
  uscita.gain.value = 0
  sfuma(uscita.gain, BRANI[deve].guadagno, ENTRA_S)
  nodo.connect(uscita).connect(colonna)
  nodo.start(0, da)
  inOnda = { nome: deve, nodo, uscita, dal: contesto.currentTime - da }
}

export function regola(r: Partial<Regolazioni>) {
  voluto = { ...voluto, ...r }
  try { aggiorna() } catch { /* come sopra */ }
}

function taglia(s: { nodo: AudioBufferSourceNode; uscita: GainNode }) {
  sfuma(s.uscita.gain, 0, TAGLIA_S)
  s.nodo.stop(mixer!.contesto.currentTime + TAGLIA_S)
  suonano.delete(s as never)
}

function effetto(nome: Effetto) {
  if (!mixer || !voluto.effetti || voluto.zitta) return
  const { contesto, abbassa, effetti } = mixer
  const ora = contesto.currentTime
  if (silenzi.tutto > 0) { if (PESO[nome]) attende = { nome, fino: ora + ASPETTA_S }; return }
  if (ora - (ultimo.get(nome) ?? -1) < FITTO_S) return
  const peso = PESO[nome] ?? 0
  for (const s of [...suonano]) {
    if (s.fine <= ora) suonano.delete(s)
    else if (peso && s.peso > peso) return
  }
  ultimo.set(nome, ora)
  const suono = pronti.get(nome)
  if (!suono) { const r = RISERVA[nome]; if (r) bip(...r); return }
  if (peso) for (const s of [...suonano]) if (s.peso) taglia(s)
  const nodo = contesto.createBufferSource(), uscita = contesto.createGain()
  nodo.buffer = suono
  uscita.gain.value = EFFETTI[nome].guadagno
  nodo.connect(uscita).connect(effetti)
  const s = { nodo, uscita, peso, fine: ora + suono.duration }
  suonano.add(s)
  nodo.onended = () => suonano.delete(s)
  nodo.start()
  if (!peso) return
  sfuma(abbassa.gain, SOTTO, 0.08)
  abbassa.gain.setValueAtTime(SOTTO, s.fine)
  abbassa.gain.linearRampToValueAtTime(1, s.fine + 0.6)
}

function bip(frequenza: number, durata: number) {
  const { contesto, effetti } = mixer!
  const onda = contesto.createOscillator()
  const volume = contesto.createGain()
  onda.type = 'square'
  onda.frequency.value = frequenza
  volume.gain.setValueAtTime(0.15, contesto.currentTime)
  volume.gain.exponentialRampToValueAtTime(0.001, contesto.currentTime + durata)
  onda.connect(volume).connect(effetti)
  onda.start()
  onda.stop(contesto.currentTime + durata)
}

assumi({
  effetto: (nome) => { try { effetto(nome) } catch { /* un suono mancato non ferma lo schermo */ } },
  silenzio: (cosa) => {
    silenzi[cosa]++
    regola({})
    let finito = false
    return () => {
      if (finito) return
      finito = true
      silenzi[cosa]--
      regola({})
      if (silenzi.tutto || !attende) return
      const { nome, fino } = attende
      attende = null
      if (mixer && mixer.contesto.currentTime <= fino) effetto(nome)
    }
  },
})
