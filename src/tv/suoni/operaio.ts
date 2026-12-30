import { Synthesizer, disableLogging, waitForReady } from 'js-synthesizer'
import motore from 'js-synthesizer/externals/libfluidsynth-2.4.6-with-libsndfile.js?url'
import { accordaSynth, rendi } from './rendi'

// Suona i MIDI fuori dalla pagina, che intanto continua a muoversi. Un lavoro alla volta, nell'ordine in cui arrivano.

export type Lavoro = { banco: string } | { nome: string; midi: string; durata: number; tondo: boolean }
export type Fatto = { nome: string; lati: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] | null }

const porta = self as unknown as { onmessage: (e: MessageEvent<Lavoro>) => void; postMessage: (m: Fatto, trasferisci?: Transferable[]) => void }
const prendi = async (indirizzo: string) => {
  const r = await fetch(indirizzo)
  if (!r.ok) throw new Error(`${r.status}`)
  return r.arrayBuffer()
}
let banco = ''
let synth: ReturnType<typeof accordaSynth> | null = null
const pronto = () => synth ??= (async () => {
  // FluidSynth è uno script vecchio stile: fuori da Node non esporta niente, si mette tra le variabili globali. Come modulo qui arriverebbe vuoto.
  const script = new TextDecoder().decode(await prendi(new URL(motore, location.href).href));
  (0, eval)(script)
  Synthesizer.initializeWithFluidSynthModule((self as unknown as { Module: unknown }).Module)
  await waitForReady()
  disableLogging()
  return accordaSynth(Synthesizer, await prendi(banco))
})()

let fila: Promise<unknown> = Promise.resolve()
porta.onmessage = ({ data }) => {
  if ('banco' in data) { banco = data.banco; return }
  const { nome, midi, durata, tondo } = data
  fila = fila.then(async () => {
    try {
      const lati = await rendi(await pronto(), await prendi(midi), durata, tondo)
      porta.postMessage({ nome, lati }, lati.map((l) => l.buffer))
    } catch {
      // Banco non scaricato: al prossimo lavoro si riprova.
      synth?.catch(() => { synth = null })
      porta.postMessage({ nome, lati: null })
    }
  })
}
