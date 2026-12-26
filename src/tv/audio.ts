let contesto: AudioContext | null = null

/** Va chiamata dentro un tocco o un clic, altrimenti il browser tiene l'audio spento. */
export function accendiAudio() {
  contesto ??= new AudioContext()
  contesto.resume().catch(() => undefined)
}

export function bip(frequenza: number, durata: number) {
  if (!contesto) return
  const onda = contesto.createOscillator()
  const volume = contesto.createGain()
  onda.type = 'square'
  onda.frequency.value = frequenza
  volume.gain.setValueAtTime(0.15, contesto.currentTime)
  volume.gain.exponentialRampToValueAtTime(0.001, contesto.currentTime + durata)
  onda.connect(volume).connect(contesto.destination)
  onda.start()
  onda.stop(contesto.currentTime + durata)
}
