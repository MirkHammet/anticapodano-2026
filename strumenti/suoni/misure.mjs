// Volume percepito secondo ITU-R BS.1770, la stessa misura della ricetta degli estratti (ebur128 di ffmpeg).
const FILTRI = [
  [[1.5308412300498355, -2.6509799951536985, 1.1690790799210682], [-1.6636551132560204, 0.7125954280732254]],
  [[1, -2, 1], [-1.9891696736297957, 0.9891990357870394]],
]
function filtra(x, [[b0, b1, b2], [a1, a2]]) {
  const y = new Float64Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v
  }
  return y
}
const inLufs = (e) => -0.691 + 10 * Math.log10(e + 1e-20)
/** @returns volume di tutto il pezzo (con le soglie della norma), momento più forte (0,4 s) e picco. */
export function volume(lati, frequenza = 44_100) {
  const pesati = lati.map((l) => FILTRI.reduce(filtra, l))
  const finestra = Math.round(0.4 * frequenza), passo = Math.round(0.1 * frequenza)
  const energie = []
  for (let i = 0; i === 0 || i + finestra <= lati[0].length; i += passo) {
    let e = 0
    for (const l of pesati) for (let j = i; j < Math.min(l.length, i + finestra); j++) e += l[j] * l[j]
    energie.push(e / finestra)
  }
  const media = (v) => v.reduce((s, x) => s + x, 0) / Math.max(1, v.length)
  const forti = energie.filter((e) => inLufs(e) > -70)
  const soglia = inLufs(media(forti)) - 10
  let picco = 0
  for (const l of lati) for (const x of l) picco = Math.max(picco, Math.abs(x))
  return { tutto: inLufs(media(forti.filter((e) => inLufs(e) > soglia))), momento: inLufs(Math.max(...energie)), picco }
}
