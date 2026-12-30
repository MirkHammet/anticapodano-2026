import type { ISynthesizer } from 'js-synthesizer'

// Da un MIDI all'audio, con lo stesso strumento e gli stessi valori degli estratti dello Squizz: FluidSynth, FluidR3_GM, guadagno 0,6, riverbero e coro predefiniti.
// Lo usano l'operaio della TV (operaio.ts) e, fuori dall'app, strumenti/suoni/componi.mjs: ciò che si misura là è ciò che si sente qua.

export const FREQUENZA = 44_100
/** Quanto si lasciano spegnere le ultime note. */
const CODA_S = 3
const PEZZO = 8_192
const ATTESA_MAX_S = 20

/** Uno strumento col banco già caricato: caricarlo costa più di un secondo, e si riusa per tutti i pezzi. */
export async function accordaSynth(Sintetizzatore: new () => ISynthesizer, banco: ArrayBuffer): Promise<ISynthesizer> {
  const synth = new Sintetizzatore()
  synth.init(FREQUENZA, { initialGain: 0.6 })
  await synth.loadSFont(banco)
  return synth
}

/** Il pezzo di prima lascia note e riverbero: si gira a vuoto finché non tace. */
function zittisci(synth: ISynthesizer) {
  synth.midiSystemReset()
  const lati = [new Float32Array(PEZZO), new Float32Array(PEZZO)]
  for (let i = 0; i < ATTESA_MAX_S * FREQUENZA; i += PEZZO) {
    synth.render(lati)
    if (lati.every((l) => l.every((x) => Math.abs(x) < 1e-5))) return
  }
}

type Lati = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>]
/**
 * @param durata secondi del brano, o dell'effetto.
 * @param tondo per i brani che girano: ciò che risuona oltre la fine si somma all'inizio, così il giro non si sente. Altrimenti la coda resta in fondo.
 */
export async function rendi(synth: ISynthesizer, midi: ArrayBuffer, durata: number, tondo: boolean): Promise<Lati> {
  await synth.resetPlayer()
  zittisci(synth)
  await synth.addSMFDataToPlayer(midi)
  await synth.playPlayer()
  const giro = Math.round(durata * FREQUENZA), tutto = giro + (tondo ? CODA_S * FREQUENZA : 0)
  const lati: Lati = [new Float32Array(tutto), new Float32Array(tutto)]
  for (let i = 0; i < tutto; i += PEZZO) synth.render(lati.map((l) => l.subarray(i, i + PEZZO)))
  if (!tondo) return lati
  return lati.map((l) => {
    for (let i = giro; i < tutto; i++) l[i - giro] += l[i]
    return l.slice(0, giro)
  }) as Lati
}
