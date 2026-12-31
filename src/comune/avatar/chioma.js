// Capelli da donna: riga in mezzo, ciocche ai lati del viso e lunghezza presa dalla foto. Coprono sempre la nuca.
import { THREE, PI, clamp, lerp, grp } from './motore.js'
import { liscio, setole, sfaccia } from './testa.js'

/** Superficie da una griglia di punti: file di uguale lunghezza, `u` lungo le file e `v` dalla prima all'ultima. */
const griglia = (file, m, giri = 3, verso = 1) => {
  const n = file[0].length,
    uv = file.flatMap((f, r) => f.map((_, i) => [(i / (n - 1)) * giri, 1 - r / (file.length - 1)])),
    ix = []
  for (let r = 0; r < file.length - 1; r++)
    for (let i = 0; i < n - 1; i++) {
      const a = r * n + i,
        b = a + 1,
        c = a + n,
        d = c + 1
      ix.push(...(verso > 0 ? [[a, c, b], [b, c, d]] : [[a, b, c], [b, d, c]]))
    }
  return new THREE.Mesh(sfaccia(file.flat(), uv, ix, 0.55), m)
}
/** Ciocca a sezione tonda lungo una linea di punti [x, y, z, raggio]. */
const ciocca = (punti, m, lati = 6) =>
  griglia(
    punti.map(([x, y, z, r]) => Array.from({ length: lati + 1 }, (_, i) => { const a = (i / lati) * 2 * PI; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r] })),
    m,
    1,
    -1,
  )

/**
 * `taglio`: 'lunghi' sulle spalle, 'medi' sotto il mento, 'raccolti' in una coda che scende davanti a una spalla.
 * `w`, `cx`, `top` e `bot` sono le misure dell'ovale del viso; `V` i suoi punti.
 */
export function chioma({ V, w, cx, top, bot, colore, taglio, frangia }) {
  const m = setole(colore, { em: 0.12 }),
    g = grp(),
    raccolti = taglio == 'raccolti',
    fondo = taglio == 'lunghi' ? bot - 0.62 : bot - 0.12,
    C = 11
  // La fronte vera, per appoggiarci sopra i capelli.
  const FRONTE = [10, 109, 67, 103, 54, 21, 162, 338, 297, 332, 284, 251, 389, 151, 108, 69, 104, 68, 337, 299, 333, 298, 9, 107, 336, 105, 334]
  const fronte = (x, y) => {
    let s = 0,
      t = 0
    for (const i of FRONTE) {
      const k = 1 / ((V[i][0] - x) ** 2 + (V[i][1] - y) ** 2 + 0.002) ** 2
      s += k
      t += k * V[i][2]
    }
    return t / s
  }
  for (const q of [-1, 1]) {
    // Un mezzo guscio per lato: dalla riga in alto scende attorno alla testa, dal bordo del viso (0) alla nuca (1).
    const col = Array.from({ length: C }, (_, c) => {
      const t = c / (C - 1),
        a = lerp(raccolti ? 1.02 : 0.98, PI, t),
        // Con la coda, sotto le tempie si parte da dietro l'orecchio: davanti c'è la guancia.
        basso = raccolti ? lerp(1.45, PI, t) : a,
        davanti = clamp(1 - t * 4),
        giro = (r, y, z = 0, an = basso) => {
          const co = Math.cos(an)
          return [cx + q * Math.sin(an) * w * r, y, -0.4 + co * (co > 0 ? 0.42 : 0.55) * r + z]
        }
      const riga = [cx, top + lerp(0.1, 0.2, Math.sin(Math.min(1, t * 1.5) * PI * 0.5)) - Math.max(0, t - 0.6) * 0.25, lerp(fronte(cx, top) + 0.03, -0.78, t)]
      const alto = giro(0.86, top + 0.09, 0, a)
      if (davanti) {
        const x = cx + q * w * 0.5
        alto.splice(0, 3, lerp(alto[0], x, davanti), lerp(alto[1], top + 0.05, davanti), lerp(alto[2], fronte(x, top) + 0.05, davanti))
      }
      const file = [riga, alto, giro(1.14, top - 0.2, 0, a), giro(1.2, -0.06)]
      if (raccolti) {
        // Tirati indietro verso l'elastico.
        const nodo = [cx + q * 0.06 * (1 - t), 0.12, -0.98]
        const giu = giro(1.1, bot + 0.3)
        return [...file, giu.map((v, i) => lerp(v, nodo[i], 0.25)), giro(0.72, bot + 0.16)]
      }
      const onda = Math.sin(c * 2.1) * 0.03
      return [
        ...file,
        giro(1.24, bot + 0.2, onda),
        giro(taglio == 'lunghi' ? 1.3 : 1.2, lerp(bot + 0.2, fondo, 0.55), davanti * 0.05 - onda),
        giro(taglio == 'lunghi' ? 1.16 : 1.02, fondo + 0.05 * Math.cos(c * 1.9), davanti * 0.12),
      ]
    })
    g.add(griglia(col[0].map((_, r) => (q < 0 ? col : [...col].reverse()).map((k) => k[r])), m, 2, -1))
    // Ciocca piena davanti all'orecchio, che incornicia il viso.
    const giu = raccolti ? bot + 0.14 : fondo
    const x = cx + q * w
    g.add(ciocca([[x * 0.8, top - 0.04, -0.08, 0.012], [x * 0.99, 0.12, -0.1, 0.05], [x * 1.06, -0.05, -0.1, raccolti ? 0.045 : 0.08], [x * 1.08, lerp(0, giu, 0.6), -0.09, raccolti ? 0.04 : 0.095], [x * (raccolti ? 0.98 : 1.0), giu, -0.05, 0.012]], m, 6))
  }
  // La riga in mezzo si apre a tendina: copre gli angoli della fronte e scende verso le tempie.
  for (const q of [-1, 1]) {
    const N = 8,
      bordo = (k) =>
        Array.from({ length: N + 1 }, (_, i) => {
          const t = i / N,
            x = cx + q * w * lerp(0.03 + 1.0 * t ** 0.85, 0.02 + 1.1 * t ** 0.7, k),
            y = lerp(top - 0.01 - 0.42 * t ** 1.7, top + 0.13 - 0.3 * t ** 2.4, k)
          return [x, y, lerp(fronte(x, Math.min(y, top)), -0.14, t ** 3) + 0.03 + 0.045 * Math.sin(k * PI * 0.6)]
        }),
      file = [1, 0.66, 0.33, 0].map(bordo)
    g.add(griglia(q > 0 ? file : file.map((f) => [...f].reverse()), m, 1))
  }
  if (frangia) {
    const sotto = Math.max(V[105][1], V[334][1]) + 0.055,
      N = 10
    const fila = (k) =>
      Array.from({ length: N + 1 }, (_, i) => {
        const u = (i / N) * 2 - 1,
          x = cx + u * w * lerp(0.6, 0.86, k),
          y = lerp(top + 0.09 - u * u * 0.05, sotto + (i % 2 ? 0.045 : 0) - u * u * 0.05, k)
        return [x, y, fronte(x, Math.min(y, top)) + lerp(0.07, 0.085, Math.sin(k * PI))]
      })
    g.add(griglia([0, 0.35, 0.7, 1].map(fila), m, 3))
  }
  if (raccolti) {
    const el = liscio([214, 60, 120])
    g.add(ciocca([[cx, 0.2, -0.94, 0.1], [cx, 0.13, -1.0, 0.13], [cx, 0.06, -1.02, 0.1]], el))
    g.add(ciocca([[cx, 0.16, -0.98, 0.08], [cx + 0.16, -0.05, -1.08, 0.16], [cx + w * 0.95, -0.4, -0.86, 0.17], [cx + w * 1.32, bot - 0.12, -0.42, 0.16], [cx + w * 1.22, bot - 0.42, -0.06, 0.11], [cx + w * 1.12, bot - 0.62, 0.02, 0.015]], m, 7))
  }
  // Orecchini a goccia, solo dove il lobo si vede.
  if (raccolti) {
    const oro = liscio([236, 190, 72], { em: 0.3 })
    for (const q of [-1, 1]) {
      const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.042), oro),
        e = V[q < 0 ? 234 : 454]
      o.scale.set(0.8, 1.7, 0.8)
      o.position.set(e[0] + q * 0.045, e[1] - 0.2, e[2] - 0.04)
      g.add(o)
    }
  }
  return g
}
