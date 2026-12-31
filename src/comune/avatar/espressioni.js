// Le smorfie della foto, caricate. Ogni forza va da 0 a 1; viso neutro e sorriso da foto danno tutto 0 e l'avatar non cambia.
// Soglie prese da misure vere: rabbia 0,55, urlo 0,75-0,85, bacio 1, broncio 0,9, occhi sgranati 0,6; un sorriso normale dà sopracciglia giù 0,85, bacio 0,42, bocca aperta 0,1.
// "Left" e "Right" sono della persona: Right = x negativa. Le coppie qui sono sempre [Right, Left].
import { clamp, lerp } from './motore.js'
import { M, OVALE } from './testa.js'

const tra = (v, da, a) => { const t = clamp(((v || 0) - da) / (a - da)); return t * t * (3 - 2 * t) }
const coppia = (b, k) => [b[k + 'Right'] || 0, b[k + 'Left'] || 0]

/**
 * Quanto è forte ogni smorfia. `aperti` = altezza diviso larghezza dei due occhi; `lingua` = quanto se ne vede (0-1).
 */
export function smorfie(b, aperti, lingua) {
  const ride = coppia(b, 'mouthSmile'),
    sorriso = (ride[0] + ride[1]) / 2,
    chiusi = coppia(b, 'eyeBlink').map((v, i) => Math.max(tra(v, 0.5, 0.7), tra(-aperti[i], -0.14, -0.09))),
    dentro = b.browInnerUp || 0,
    giu = coppia(b, 'browDown').map((v) => tra(v, 0.4, 0.6) * (1 - tra(sorriso, 0.3, 0.6))),
    su = coppia(b, 'browOuterUp').map((v, i) => Math.max(tra(v, 0.5, 0.85), tra(dentro, 0.5, 0.9)) * (1 - giu[i])),
    storta = (b.mouthLeft || 0) - (b.mouthRight || 0) + ((b.jawLeft || 0) - (b.jawRight || 0)) * 0.7,
    ghigno = ride[1] - ride[0]
  const x = {
    bocca: Math.max(tra(b.jawOpen, 0.18, 0.6), lingua > 0 ? 0.4 : 0),
    su,
    giu,
    sgranati: coppia(b, 'eyeWide').map((v, i) => Math.max(tra(v, 0.22, 0.6), su[i] * 0.45) * (1 - chiusi[i])),
    chiusi: chiusi.map((v) => (v > 0.5 ? 1 : 0)),
    bacio: Math.max(tra(b.mouthPucker, 0.55, 0.95), tra(b.mouthFunnel, 0.35, 0.8)) * (1 - tra(sorriso, 0.35, 0.6)),
    broncio: Math.max(tra(b.mouthShrugLower, 0.58, 0.9), tra(((b.mouthFrownLeft || 0) + (b.mouthFrownRight || 0)) / 2, 0.25, 0.6)) * (1 - tra(sorriso, 0.3, 0.55)),
    storta: Math.sign(storta) * tra(Math.abs(storta), 0.25, 0.6),
    ghigno: Math.sign(ghigno) * tra(Math.abs(ghigno), 0.22, 0.5),
    naso: tra(((b.noseSneerLeft || 0) + (b.noseSneerRight || 0)) / 2, 0.3, 0.65),
    lingua,
  }
  x.forza = Math.max(...Object.values(x).flat().map(Math.abs))
  return x
}

/** Sposta i punti del viso. Le zone sono nel viso campione `M`, così valgono per tutti; gli spostamenti si sommano alla faccia della persona. */
export function deforma(V, x) {
  if (!x.forza) return V
  // Il contorno della fronte resta fermo: cranio e capelli partono da lì, e la pelle li bucherebbe.
  const fermi = new Set(OVALE.filter((i) => M[i][1] > -0.2))
  return V.map((p, i) => {
    const [mx, my] = M[i],
      q = mx < 0 ? 0 : 1,
      v = mx < 0 ? -1 : 1,
      zona = (cx, cy, rx, ry) => Math.exp(-(((mx - cx) / rx) ** 2) - ((my - cy) / ry) ** 2)
    let [X, Y, Z] = p
    // Labbra: verso il centro e in avanti, a becco.
    const labbra = zona(0, -0.48, 0.19, 0.12)
    if (x.bacio) {
      const k = x.bacio * Math.min(1, labbra * 1.25)
      X = lerp(X, X * 0.42, k)
      Y = lerp(Y, V[13][1] + (Y - V[13][1]) * 1.45, k)
      Z += 0.14 * k
    }
    // Sopracciglia: su ad arco, o giù verso il naso con la coda che sale.
    if (!fermi.has(i)) Y += x.su[q] * 0.13 * zona(v * 0.22, 0.14, 0.2, 0.09) * clamp((0.25 - my) / 0.08)
    Y -= x.giu[q] * 0.1 * zona(v * 0.09, 0.11, 0.09, 0.08)
    if (!fermi.has(i)) Y += x.giu[q] * 0.08 * zona(v * 0.33, 0.1, 0.09, 0.08)
    X -= v * x.giu[q] * 0.025 * zona(v * 0.09, 0.11, 0.09, 0.08)
    // Naso arricciato.
    Y += x.naso * 0.045 * zona(v * 0.08, -0.3, 0.09, 0.09)
    // Angoli della bocca: giù col broncio, su da una parte sola col ghigno.
    const angolo = zona(v * 0.15, -0.44, 0.075, 0.07)
    Y -= x.broncio * 0.075 * angolo
    Y += x.broncio * 0.03 * zona(0, -0.48, 0.08, 0.07)
    Z += x.broncio * 0.06 * zona(0, -0.54, 0.12, 0.05)
    if (x.ghigno * v > 0) {
      X += v * 0.055 * Math.abs(x.ghigno) * angolo
      Y += 0.085 * Math.abs(x.ghigno) * zona(v * 0.17, -0.42, 0.1, 0.1)
    }
    X += x.storta * 0.13 * zona(0, -0.52, 0.24, 0.2)
    // Mandibola: scende tutto ciò che sta sotto il labbro di sopra, di meno verso le orecchie.
    const sotto = clamp((-0.452 - my) / (0.04 + 0.7 * Math.max(0, Math.abs(mx) - 0.13)))
    Y -= x.bocca * 0.23 * sotto
    Y += x.bocca * 0.02 * zona(0, -0.4, 0.12, 0.05)
    if (!x.bacio) X *= 1 - 0.1 * x.bocca * labbra
    return [X, Y, Z]
  })
}

/** Sguardo: strabismo e occhiate di lato, più marcati. `t` va da 0 a 1 lungo l'occhio, da sinistra a destra di chi guarda. */
export function sguardo(occ, b) {
  // Occhi dritti: differenza sotto -0,06. Storti: da 0,18 in su.
  const storti = tra(occ[0].t - occ[1].t, 0.02, 0.16),
    lato = Math.max(...['In', 'Out'].flatMap((k) => coppia(b, 'eyeLook' + k)))
  const k = Math.max(storti * 1.6, tra(lato, 0.72, 0.95) * 0.5)
  return k ? occ.map((e) => ({ ...e, t: clamp(0.5 + (e.t - 0.5) * (1 + k), 0.14, 0.86) })) : occ
}
