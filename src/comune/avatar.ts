// Dalla foto all'avatar, tutto nel browser: così un avatar si fa anche a festa iniziata, senza nessuno davanti.
// Aspetto provvisorio: conta solo il contratto, una foto quadrata entra e un'immagine in data URI esce (meno di 200.000 caratteri).

const LATO = 96
// Trama ordinata 4x4, come faceva la prima PlayStation per nascondere i pochi colori (5 bit per canale).
const TRAMA = [-4, 0, -3, 1, 2, -2, 3, -1, -3, 1, -4, 0, 3, -1, 2, -2]

export async function generaAvatar(foto: HTMLImageElement): Promise<string> {
  const tela = document.createElement('canvas')
  tela.width = tela.height = LATO
  const c = tela.getContext('2d', { willReadFrequently: true })!
  c.filter = 'contrast(1.15) saturate(1.25)'
  c.drawImage(foto, 0, 0, LATO, LATO)
  const punti = c.getImageData(0, 0, LATO, LATO)
  for (let i = 0; i < punti.data.length; i++) {
    if (i % 4 === 3) continue
    const n = i >> 2
    punti.data[i] = Math.min(255, Math.max(0, punti.data[i] + TRAMA[(n % 4) + 4 * (Math.floor(n / LATO) % 4)])) & 0xf8
  }
  c.putImageData(punti, 0, 0)
  return tela.toDataURL('image/png')
}
