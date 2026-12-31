// Dalla foto a una testa 3D scolpita e dipinta: la foto serve solo a prendere misure e colori, non compare mai.
import { THREE, PI, clamp, lerp, rng, mat, grp, cv } from './motore.js'
import { analizza, ritaglio, rapporto as AL } from './volto.js'
import VO from './volto.json'
import { chioma } from './chioma.js'
import { deforma, sguardo, smorfie } from './espressioni.js'
export const M = VO.m
const MIR = M.map((p) => {
  let b = 0,
    d = 9
  M.forEach((q, i) => {
    const e = (q[0] + p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2
    if (e < d) {
      d = e
      b = i
    }
  })
  return b
})
export const css = (c, k = 1) => `rgb(${c.map((v) => clamp(v * k, 0, 255) | 0).join()})`
export const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)),
  lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11,
  add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
// ---- punti scelti per il modello a pochi poligoni (meta' x<0 e linea di mezzo); l'altra meta' e' specchiata
const MEZZO = [10, 151, 9, 168, 6, 195, 4, 2, 0, 13, 14, 17, 18, 200, 152]
const META = [
  109, 67, 103, 54, 21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 176, 108, 69, 104, 68, 107, 105, 70, 55, 52, 46, 33, 160, 158, 133, 153,
  144, 193, 245, 122, 47, 126, 198, 129, 48, 98, 220, 45, 119, 117, 50, 205, 187, 207, 214, 206, 216, 212, 61, 39, 37, 181, 84, 78, 81, 178,
  202, 204, 32, 170, 169, 228, 226,
]
const LAB = [78, 81, 13, 311, 308, 402, 14, 178],
  OC = [33, 160, 158, 133, 153, 144]
const M2 = (i) => MIR[i],
  xy = (i) => [M[i][0], M[i][1]]
const dentro = (p, poli) => {
  let k = false
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const a = poli[i],
      b = poli[j]
    if (a[1] > p[1] != b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) k = !k
  }
  return k
}
const TRI = (() => {
  const ids = [...MEZZO, ...META],
    P = ids.map(xy),
    n = P.length
  P.push([-9, -9], [9, -9], [0, 12])
  let T = [[n, n + 1, n + 2]]
  for (let i = 0; i < n; i++) {
    const p = P[i],
      bad = [],
      ok = []
    for (const t of T) {
      const [a, b, c] = t.map((k) => P[k]),
        D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])),
        q = (v) => v[0] * v[0] + v[1] * v[1],
        ux = (q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / D,
        uy = (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / D
      ;(Math.hypot(p[0] - ux, p[1] - uy) < Math.hypot(a[0] - ux, a[1] - uy) - 1e-9 ? bad : ok).push(t)
    }
    const E = []
    for (const t of bad)
      for (let k = 0; k < 3; k++) {
        const e = [t[k], t[(k + 1) % 3]]
        if (!bad.some((u) => u != t && u.includes(e[0]) && u.includes(e[1]))) E.push(e)
      }
    T = [...ok, ...E.map((e) => [...e, i])]
  }
  const hull = [10, 109, 67, 103, 54, 21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 176, 152].map(xy)
  const poli = [...hull, [0.001, -0.7], [0.001, 0.3]]
  const O = []
  for (const t of T) {
    if (t.some((k) => k >= n)) continue
    const c = [0, 1].map((z) => (P[t[0]][z] + P[t[1]][z] + P[t[2]][z]) / 3)
    if (!dentro(c, poli)) continue
    let v = t.map((k) => ids[k])
    const [a, b, d] = v.map(xy)
    if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0) v = [v[0], v[2], v[1]]
    O.push(v, [M2(v[0]), M2(v[2]), M2(v[1])])
  }
  return O
})()
const OV2 = [10, 109, 67, 103, 54, 21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 176, 152]
export const OVALE = [...OV2, ...OV2.slice(1, -1).reverse().map(M2)]
const L2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
// ---------------------------------------------------------------- misure dalla foto
// un disegno qualsiasi ridotto a cinque tinte piatte coi bordi morbidi, come una decalcomania dipinta
function tinte(P, K = 5) {
  const st = P.filter((_, i) => i % Math.max(1, (P.length / 900) | 0) == 0).map((p) => p[2])
  let C = [st[0]]
  while (C.length < K)
    C.push(
      st.reduce(
        (b, c) => {
          const d = Math.min(...C.map((q) => (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2))
          return d > b[0] ? [d, c] : b
        },
        [-1, st[0]],
      )[1],
    )
  const vic = (c) => {
    let b = 0,
      d = 1e9
    C.forEach((q, i) => {
      const e = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2
      if (e < d) {
        d = e
        b = i
      }
    })
    return b
  }
  for (let k = 0; k < 6; k++) {
    const S = C.map(() => [0, 0, 0, 0])
    for (const c of st) {
      const i = vic(c)
      S[i][0] += c[0]
      S[i][1] += c[1]
      S[i][2] += c[2]
      S[i][3]++
    }
    C = C.map((c, i) => (S[i][3] ? S[i].slice(0, 3).map((v) => v / S[i][3]) : c))
  }
  const W = 84,
    H = 72,
    V = C.map(() => new Float32Array(W * H)),
    R = 5
  for (const [u, v, c] of P) {
    if (u < 0 || v < 0 || u > 1 || v > 1) continue
    const i = vic(c),
      X = (u * W) | 0,
      Y = (v * H) | 0
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const a = X + x,
          b = Y + y
        if (a >= 0 && b >= 0 && a < W && b < H) V[i][b * W + a] += Math.exp(-(x * x + y * y) / 8)
      }
  }
  return {
    W,
    H,
    C,
    i: Array.from({ length: W * H }, (_, q) => {
      let b = 0
      V.forEach((v, i) => {
        if (v[q] > V[b][q]) b = i
      })
      return b
    }),
  }
}
/** Mascella più stretta, mento e naso più fini, il resto del viso resta il suo. */
const dolce = ([x, y, z]) => [x * (1 - 0.13 * clamp((-0.08 - y) / 0.4) * clamp(Math.abs(x) / 0.3)), y, z > 0 ? z * 0.78 : z]
export async function scheda(url, o = {}) {
  const im = typeof url == 'string' ? new Image() : url
  if (typeof url == 'string') {
    im.src = url
    await im.decode()
  }
  if (o.teschio) return finta(im, o)
  const a = await analizza(im, o.ovale)
  if (!a) return o.ovale ? finta(im, o) : null
  const S = a.S,
    d = a.foto.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, S, S).data,
    P = a.pt,
    c0 = P[168],
    fh = L2(P[10], P[152])
  const R = [0, 1, 2].map((i) => [a.mat[i * 4], a.mat[i * 4 + 1], a.mat[i * 4 + 2]]),
    yaw = Math.atan2(R[2][0], R[2][2])
  const cam = (p) => [(p[0] - c0[0]) / fh, (c0[1] - p[1]) / fh, -(p[2] - c0[2]) / fh],
    tes = (q) => R.map((r) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2])
  const foto = (q) => {
    const v = [0, 1, 2].map((j) => R[0][j] * q[0] + R[1][j] * q[1] + R[2][j] * q[2])
    return [c0[0] + v[0] * fh, c0[1] - v[1] * fh]
  }
  const mk = (u, v) => (u < 0 || v < 0 || u >= 1 || v >= 1 ? -1 : a.mask.d[((v * a.mask.h) | 0) * a.mask.w + ((u * a.mask.w) | 0)])
  const px = (u, v) => {
      const i = clamp((u * S) | 0, 0, S - 1),
        j = clamp((v * S) | 0, 0, S - 1),
        q = (j * S + i) * 4
      return [d[q], d[q + 1], d[q + 2]]
    },
    nel = (u, v) => {
      if (u < 0 || v < 0 || u >= 1 || v >= 1) return false
      const c = px(u, v)
      return !(Math.abs(c[0] - 136) < 2 && Math.abs(c[1] - 136) < 2 && Math.abs(c[2] - 136) < 2)
    }
  const zona = (u, v, r, f) => {
    const l = []
    for (let j = -4; j <= 4; j++)
      for (let i = -4; i <= 4; i++) {
        const U = u + (i / 4) * r * fh,
          W = v + (j / 4) * r * fh
        if (nel(U, W) && (!f || f(U, W))) l.push(px(U, W))
      }
    return l
  }
  const med = (l) => {
    if (!l.length) return null
    const s = [...l].sort((p, q) => lum(p) - lum(q)),
      k = s.slice((s.length * 0.35) | 0, Math.ceil(s.length * 0.75))
    return [0, 1, 2].map((i) => k.reduce((t, v) => t + v[i], 0) / k.length)
  }
  const vicino = yaw > 0 ? -1 : 1 // meta' del viso meglio visibile (segno di x nel modello)
  // geometria: si toglie la rotazione della testa, si rifa' la meta' nascosta, si carica un po' l'espressione
  let V = P.slice(0, 468).map((p) => tes(cam(p)))
  const w = clamp((Math.abs(yaw) - 0.12) / 0.35)
  const lato = M.map((p) => clamp(0.5 - Math.sign(vicino) * p[0] * 6))
  V = V.map((v, i) => {
    const m = V[MIR[i]],
      k = lato[i] * w * 0.8
    return [lerp(v[0], -m[0], k), lerp(v[1], m[1], k), lerp(v[2], m[2], k)]
  })
  // Con le donne niente caricatura: esagerare i tratti allarga naso e mascella.
  const E = o.carica ?? (o.donna ? 0.85 : 1.5)
  V = V.map((v, i) => v.map((q, k) => clamp(M[i][k] + (q - M[i][k]) * (k == 2 ? 0.8 : E), M[i][k] - 0.2, M[i][k] + 0.2)))
  // colori
  const FAC = (u, v) => mk(u, v) == 3
  let pl = []
  for (const i of [50, 280, 117, 346, 151, 9, 205, 425, 195])
    if (Math.sign(M[i][0]) == vicino || Math.abs(M[i][0]) < 0.05 || Math.abs(yaw) < 0.2) pl.push(...zona(P[i][0], P[i][1], 0.045, FAC))
  let pelle = med(pl) || [215, 165, 130]
  {
    const l = lum(pelle),
      t = clamp(l * 1.12, 162, 200)
    pelle = pelle.map((v) => (v * t) / l)
    const g = lum(pelle),
      s = (pelle[0] - pelle[2]) / g
    const obi = clamp(s, 0.42, 0.56)
    pelle = [g * (1 + obi * 0.55), g * (0.99 - obi * 0.08), g * (1 - obi * 0.62)].map((v, i) => lerp(v, pelle[i], 0.25))
  }
  if (o.donna) V = V.map((v) => dolce(v))
  const lc = lum(med(pl) || pelle)
  const scuro = (q, f = 0.25) => {
    const s = [...q].sort((p, r) => lum(p) - lum(r)).slice(0, Math.max(1, (q.length * f) | 0))
    return [0, 1, 2].map((i) => s.reduce((t, v) => t + v[i], 0) / s.length)
  }
  const sop = scuro([105, 66, 107, 334, 296, 336].flatMap((i) => zona(P[i][0], P[i][1], 0.03)))
  const hp = []
  for (let j = 0; j < S; j += 3)
    for (let i = 0; i < S; i += 3)
      if (mk(i / S, j / S) == 1 && nel(i / S, j / S) && Math.hypot(i / S - c0[0], j / S - c0[1]) < 1.0 * fh) hp.push(px(i / S, j / S))
  const nHair0 = (hp.length * 9) / S / S / fh / fh
  let tagliata = 0
  for (const k of [-0.18, 0, 0.18]) {
    const [u, v] = foto([k, 0.44, -0.2])
    if (!nel(u, v)) tagliata++
  }
  const nHair = nHair0 < 0.05 && tagliata ? 0.05 : nHair0
  // Lunghezza dei capelli: quanta parte della foto occupano sotto il mento.
  const sottoMento = (() => {
    let n = 0,
      tutti = 1
    for (let j = Math.ceil(P[152][1] * S); j < S; j += 3)
      for (let i = 0; i < S; i += 3)
        if (nel(i / S, j / S)) {
          tutti++
          if (mk(i / S, j / S) == 1) n++
        }
    return n / tutti
  })()
  const taglio = sottoMento > 0.12 ? 'lunghi' : sottoMento > 0.025 ? 'medi' : 'raccolti'
  const frangia = [151, 108, 337, 109, 338].filter((i) => mk(P[i][0], P[i][1]) == 1).length >= 2
  let capelli = nHair0 > 0.02 ? med(hp.sort((p, q) => lum(p) - lum(q)).slice(0, (hp.length * 0.7) | 0)) : sop
  {
    const l = lum(capelli)
    capelli = capelli.map((v) => (v * clamp(l, 34, 170)) / l)
    if (o.donna) {
      // Più luce e più colore: i biondi e i rossi in ombra diventano grigi.
      const k = med(hp) || capelli,
        m = lum(k),
        t = clamp(m * 1.4, 44, 200)
      capelli = k.map((v) => clamp(((m + (v - m) * 1.3) * t) / m, 0, 255))
      // I chiari sulla pelle rosata sembrano rosa: un filo di giallo.
      const b = clamp((t - 110) / 60)
      capelli = [capelli[0], capelli[1] * (1 + 0.07 * b), capelli[2] * (1 - 0.22 * b)]
    }
  }
  // barba: quanto sono piu' scuri baffi, mento e mascella rispetto alle guance
  const sc = (i) => {
      const z = zona(P[i][0], P[i][1], 0.03, FAC)
      return z.length > 20 ? 1 - lum(med(z)) / lc : null
    },
    mean = (l) => {
      l = l.filter((v) => v != null)
      return l.length ? l.reduce((p, q) => p + q, 0) / l.length : 0
    },
    lt = (i) => (vicino < 0 == M[i][0] < 0 ? i : MIR[i])
  const bMento = mean([199, 200, lt(208), lt(171)].map(sc)),
    bBaffi = mean([164, lt(167), lt(165)].map(sc)),
    bMasc = mean([lt(172), lt(136), lt(138), lt(192)].map(sc))
  const barba =
    (o.donna ? 0 : o.barba) ??
    (bMento > 0.2 && bBaffi > 0.16 && (bMento + bBaffi + bMasc) / 3 > 0.24 ? clamp(((bMento + bBaffi + bMasc) / 3) * 2, 0.5, 1) : 0)
  // labbra
  let labbra = med([0, 37, 267, 17, 84, 314].flatMap((i) => zona(P[i][0], P[i][1], 0.012))) || pelle
  {
    const r = labbra[0] / lum(labbra)
    labbra = [lum(pelle) * 1.02, lum(pelle) * 0.52, lum(pelle) * 0.5].map((v, i) =>
      lerp(v, (labbra[i] * lum(pelle) * 0.8) / lum(labbra), 0.35),
    )
  }
  // Lingua fuori: rosso acceso, più della pelle, che riempie la bocca o copre il labbro di sotto.
  const lingua = (() => {
    const base = med(pl) || pelle,
      rosso = (c) => (c[0] - c[1]) / Math.max(1, lum(c)),
      quanta = (a, b, n) => {
        let k = 0
        for (let j = 0; j < n; j++) for (const l of [-0.03, 0, 0.03]) {
          const t = (j + 0.5) / n,
            c = px(lerp(P[a][0], P[b][0], t) + l * fh, lerp(P[a][1], P[b][1], t))
          if (rosso(c) > rosso(base) + 0.24 && lum(c) > lum(base) * 0.42) k++
        }
        return k / n / 3
      },
      aperta = L2(P[13], P[14]) / fh
    return aperta > 0.035 && (quanta(18, 200, 6) > 0.4 || (aperta > 0.07 && quanta(13, 14, 10) > 0.6)) ? 1 : 0
  })()
  const alto = (a, b, c, e) => L2(P[a], P[b]) / L2(P[c], P[e])
  const smorfia = smorfie(a.bs, [alto(159, 145, 33, 133), alto(386, 374, 362, 263)], lingua)
  V = deforma(V, smorfia)
  // bocca aperta e denti
  const gap = V[13][1] - V[14][1]
  let chiari = 0,
    nb = 0
  const poliB = LAB.map((i) => [P[i][0], P[i][1]])
  for (let j = 0; j < 40; j++)
    for (let i = 0; i < 60; i++) {
      const x0 = Math.min(...poliB.map((p) => p[0])),
        x1 = Math.max(...poliB.map((p) => p[0])),
        y0 = Math.min(...poliB.map((p) => p[1])),
        y1 = Math.max(...poliB.map((p) => p[1])),
        u = lerp(x0, x1, i / 60),
        v = lerp(y0, y1, j / 40)
      if (dentro([u, v], poliB)) {
        nb++
        const c = px(u, v)
        if (lum(c) > lc * 0.62 && (c[0] - c[2]) / lum(c) < 0.55) chiari++
      }
    }
  const denti = nb ? chiari / nb : 0
  // occhi: posizione dell'iride rispetto agli angoli
  const occhio = (e, i0, i1, su, giu, ir) => {
    const A = P[i0],
      B = P[i1],
      C = P[ir],
      L = L2(A, B),
      ux = (B[0] - A[0]) / L,
      uy = (B[1] - A[1]) / L,
      dx = C[0] - A[0],
      dy = C[1] - A[1]
    const rag = [1, 2, 3, 4].reduce((t, k) => t + L2(P[ir + k], C), 0) / 4 / L
    const ci = scuro(zona(C[0], C[1], 0.022), 0.6)
    return { t: (dx * ux + dy * uy) / L, h: (-dx * uy + dy * ux) / L, r: rag, c: ci }
  }
  const occ = [occhio(0, 33, 133, 159, 145, 468), occhio(1, 362, 263, 386, 374, 473)]
  if (w > 0.5) {
    const n = vicino < 0 ? 0 : 1,
      q = occ[n]
    occ[1 - n] = { ...q }
  }
  // occhiali: sul ponte del naso il colore cambia di netto rispetto alla pelle
  let occhiali = o.occhiali
  if (occhiali === undefined) {
    const pt = []
    for (let k = 0; k <= 16; k++) {
      const t = k / 16,
        u = lerp(P[168][0], P[195][0], t),
        v = lerp(P[168][1], P[195][1], t)
      pt.push(med(zona(u, v, 0.008)))
    }
    const L = pt.map(lum),
      mx = Math.max(...L),
      q = pt.filter((c, i) => i > 1 && i < 14 && lum(c) < mx * 0.62)
    const mo = [111, 340, 117, 346, 31, 261].map((i) => zona(P[i][0], P[i][1], 0.05)).flat(),
      sm = scuro(mo, 0.12)
    occhiali = q.length >= 1 && q.length <= 9 && lum(sm) < lc * 0.42 ? mix(scuro(q, 0.5), sm, 0.4) : null
  }
  // sagoma di capelli e cappello, per angoli attorno alla testa: 0 = in alto, poi verso i lati
  const NA = 13,
    ang = (k) => (k / (NA - 1)) * PI * 0.94,
    cen = [0, -0.02]
  const son = (cl, lt_) =>
    Array.from({ length: NA }, (_, k) => {
      const an = ang(k)
      let in_ = null,
        out = null,
        fuori = false
      for (let r = 0.2; r < 1.25; r += 0.012) {
        const q = [cen[0] + Math.sin(an) * r * lt_ * 0.86, cen[1] + Math.cos(an) * r, lerp(-0.12, -0.42, clamp(r * 1.1))],
          [u, v] = foto(q)
        if (!nel(u, v)) {
          fuori = true
          break
        }
        const m = mk(u, v)
        if (cl.includes(m)) {
          if (in_ == null) in_ = r
          if (out == null || r - out < 0.07) out = r
        }
      }
      return { in_, out: in_ == null ? null : out, fuori }
    })
  const HL = son([1], -1),
    HR = son([1], 1),
    CL = son([5], -1),
    CR = son([5], 1)
  const buona = w > 0.5 ? (vicino < 0 ? [HL, HL] : [HR, HR]) : [HL, HR],
    buonaC = w > 0.5 ? (vicino < 0 ? [CL, CL] : [CR, CR]) : [CL, CR]
  let cp = []
  for (let j = 0; j < S; j += 3)
    for (let i = 0; i < S; i += 3)
      if (mk(i / S, j / S) == 5 && j / S < P[10][1] + 0.04 * fh && Math.abs(i / S - P[10][0]) < 0.45 * fh && nel(i / S, j / S))
        cp.push([i / S, j / S, px(i / S, j / S)])
  let cappello = null
  if ((cp.length * 9) / S / S / fh / fh > 0.03 && o.cappello !== false && !o.donna) {
    const vs = cp.map((c) => c[1]).sort((p, q) => p - q),
      y1 = vs[(vs.length * 0.98) | 0],
      y0 = vs[(vs.length * 0.02) | 0],
      fascia = med(cp.filter((c) => c[1] > y1 - 0.13 * fh).map((c) => c[2])),
      alto = cp.filter((c) => c[1] < y1 - 0.2 * fh).map((c) => c[2])
    const top_ = cp.filter((c) => c[1] < y1 - 0.16 * fh),
      us = top_.map((c) => c[0]).sort((p, q) => p - q),
      u0 = us[(us.length * 0.03) | 0],
      u1 = us[(us.length * 0.97) | 0]
    const mosaico = top_.length > 40 ? tinte(top_.map((c) => [(c[0] - u0) / (u1 - u0), (c[1] - y0) / (y1 - 0.16 * fh - y0), c[2]])) : null
    cappello = { mosaico, fascia, alto: alto.length > 40 ? med(alto) : fascia, h: (y1 - y0) / fh, ch: (P[10][1] - y1) / fh }
  }
  const vv = []
  for (let j = 0; j < S; j += 4) for (let i = 0; i < S; i += 4) if (mk(i / S, j / S) == 4 && nel(i / S, j / S)) vv.push(px(i / S, j / S))
  let veste = med(vv) || [70, 70, 90]
  {
    const l = lum(veste)
    if (l < 46) veste = veste.map((v) => (v * 46) / Math.max(l, 1))
  }
  return {
    V,
    pelle,
    capelli,
    sopr: sop.map((v) => (v * clamp(lum(sop), 24, 120)) / lum(sop)),
    labbra,
    barba,
    veste,
    denti,
    gap,
    occ: sguardo(occ, a.bs),
    smorfia,
    occhiali,
    cappello,
    sag: buona,
    ang,
    cen,
    nHair,
    taglio,
    frangia,
    yaw,
    fh,
    bs: a.bs,
    o,
    mis: { bMento, bBaffi, bMasc },
  }
}
// volto indicato a mano e non riconosciuto: modello generico coi colori presi dentro l'ovale. Se e' grigio o avorio diventa un teschio
function finta(im, o) {
  const base = {
    V: M.map((p) => [...p]),
    teschio: 1,
    pelle: [228, 214, 178],
    capelli: [215, 205, 180],
    sopr: [120, 104, 80],
    labbra: [200, 180, 140],
    barba: 0,
    veste: o.veste || [44, 44, 54],
    denti: 1,
    gap: 0.05,
    occ: [],
    occhiali: o.occhiali ?? null,
    cappello: null,
    sag: null,
    ang: (k) => (k / 12) * PI * 0.94,
    cen: [0, -0.02],
    nHair: 0,
    yaw: 0,
    bs: {},
    o,
  }
  if (!o.ovale) return base
  const c = ritaglio(im, o.ovale, 96),
    d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, 96, 96).data
  // coordinate dell'ovale: -1..1 dal centro ai bordi
  const presi = (f) => {
    const l = []
    for (let j = 0; j < 96; j++)
      for (let i = 0; i < 96; i++) {
        const x = ((i / 96 - 0.5) * 2.1 * 2 * o.ovale.h * AL(im)) / (o.ovale.w || 0.01),
          y = (j / 96 - 0.55) * 2.1 * 2,
          q = (j * 96 + i) * 4
        if (d[q + 3] > 200 && f(x, y)) l.push([d[q], d[q + 1], d[q + 2]])
      }
    return l
  }
  const media = (l, a, b) => {
    if (!l.length) return null
    const s = [...l].sort((p, q) => lum(p) - lum(q)),
      k = s.slice((s.length * a) | 0, Math.max(1, Math.ceil(s.length * b)))
    return [0, 1, 2].map((i) => k.reduce((t, v) => t + v[i], 0) / k.length)
  }
  const dent = presi((x, y) => x * x + y * y < 0.6),
    viso = media(dent, 0.45, 0.85),
    sat = viso ? (Math.max(...viso) - Math.min(...viso)) / Math.max(...viso) : 0
  const sotto = media(
    presi((x, y) => y > 1.25 && Math.abs(x) < 1.4),
    0.3,
    0.8,
  )
  if (sotto && !o.veste) base.veste = sotto.map((v) => v * Math.max(1, 46 / Math.max(lum(sotto), 1)))
  // Una donna molto chiara non deve diventare un teschio.
  if (o.teschio ?? (!viso || (!o.donna && sat < 0.3 && lum(viso) > 70))) return base
  const l = lum(viso),
    pelle = viso.map((v) => (v * clamp(l * 1.12, 120, 200)) / l),
    sopra = media(
      presi((x, y) => y < -1 && y > -1.35 && Math.abs(x) < 0.5),
      0.1,
      0.6,
    ) || [60, 44, 34],
    sl = lum(sopra),
    cap = sopra.map((v) => (v * clamp(sl, 34, 150)) / Math.max(sl, 1))
  const giro = () => Array.from({ length: 13 }, () => ({ in_: null, out: null, fuori: true })),
    occ = { t: 0.5, h: 0, r: 0.2, c: [70, 48, 34] }
  return {
    ...base,
    teschio: 0,
    pelle,
    capelli: cap,
    sopr: cap.map((v) => v * 0.8),
    labbra: mix(pelle, [lum(pelle) * 1.02, lum(pelle) * 0.5, lum(pelle) * 0.5], 0.6),
    denti: 0,
    gap: 0,
    occ: [occ, { ...occ }],
    sag: [giro(), giro()],
    nHair: 0.2,
  }
}
// ---------------------------------------------------------------- geometria
// facce piane con un filo di sfumatura: spigoli visibili ma non a scalini
export const sfaccia = (p, uv, ix, morb = 0.25) => {
  const g = new THREE.BufferGeometry(),
    n = p.map(() => [0, 0, 0]),
    F = ix.map((t) => {
      const [a, b, c] = t.map((i) => p[i]),
        u = b.map((v, k) => v - a[k]),
        v = c.map((q, k) => q - a[k]),
        f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        l = Math.hypot(...f) || 1
      const N = f.map((q) => q / l)
      t.forEach((i) => N.forEach((q, k) => (n[i][k] += q)))
      return N
    })
  n.forEach((v) => {
    const l = Math.hypot(...v) || 1
    v.forEach((q, k) => (v[k] = q / l))
  })
  const sott = ix.map((t) => {
    const [a, b, c] = t.map((i) => p[i]),
      d = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]),
      A = d(a, b),
      B = d(b, c),
      C = d(c, a),
      h = (A + B + C) / 2,
      ar = Math.sqrt(Math.max(0, h * (h - A) * (h - B) * (h - C))),
      q = (6.93 * ar) / (A * A + B * B + C * C)
    return clamp(1.15 - q * 1.6)
  })
  const pp = [],
    uu = [],
    nn = []
  ix.forEach((t, j) =>
    t.forEach((i) => {
      pp.push(...p[i])
      uu.push(...(uv ? uv[i] : [0.5, 0.5]))
      const q = F[j].map((f, k) => lerp(f, n[i][k], Math.max(morb, sott[j]))),
        l = Math.hypot(...q) || 1
      nn.push(q[0] / l, q[1] / l, q[2] / l)
    }),
  )
  g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3))
  g.userData.sp = 1
  return g
}
const T3 = (c) => {
  const t = new THREE.CanvasTexture(c)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.generateMipmaps = false
  t.flipY = false
  return t
}
const T3k = (c) => {
  const t = T3(c)
  t.flipY = true
  return t
}
export const liscio = (c, o = {}) => {
  const k = cv(2, 2),
    x = k.getContext('2d')
  x.fillStyle = typeof c == 'string' ? c : css(c)
  x.fillRect(0, 0, 2, 2)
  return mat(T3(k), { aff: 0, ...o })
}
export const setole = (c, o = {}) => {
  const k = cv(64, 64),
    x = k.getContext('2d')
  x.fillStyle = css(c)
  x.fillRect(0, 0, 64, 64)
  const r = rng(5)
  for (let i = 0; i < 46; i++) {
    x.fillStyle = r() < 0.5 ? css(c, 0.72) : css(add(c, [14, 12, 10]), 1.22)
    x.globalAlpha = 0.55
    const X = r() * 64,
      w = 1 + r() * 3,
      y = r() * 50
    x.beginPath()
    x.moveTo(X, y)
    x.lineTo(X + w, y + 4)
    x.lineTo(X + w * 0.6, y + 18 + r() * 34)
    x.fill()
  }
  return mat(T3(k), { aff: 0, ...o })
}
// ---------------------------------------------------------------- pittura del viso, in coordinate della testa
const T = 320,
  BX = -0.6,
  BY = 0.42,
  BK = 1.2
const U = (v) => [(v[0] - BX) / BK, (BY - v[1]) / BK]
function dipingi(s) {
  const c = cv(T, T),
    x = c.getContext('2d'),
    V = s.V,
    p = (i) => {
      const u = U(V[i])
      return [u[0] * T, u[1] * T]
    },
    K = T / BK
  const pk = s.pelle,
    donna = s.o.donna && !s.teschio,
    sm = s.teschio ? null : s.smorfia,
    forte = sm?.forza || 0
  const poli = (l, f, ch = true) => {
    x.beginPath()
    l.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)))
    if (ch) x.closePath()
    f && ((x.fillStyle = f), x.fill())
  }
  const mac = (q, rx, ry, col, al) => {
    x.save()
    x.translate(...q)
    x.scale(rx * K, ry * K)
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1)
    const cc = col.map((v) => clamp(v, 0, 255) | 0).join()
    g.addColorStop(0, `rgba(${cc},${al})`)
    g.addColorStop(0.55, `rgba(${cc},${al * 0.6})`)
    g.addColorStop(1, `rgba(${cc},0)`)
    x.fillStyle = g
    x.beginPath()
    x.arc(0, 0, 1, 0, 7)
    x.fill()
    x.restore()
  }
  const tr = (l, w, col, al = 1) => {
    x.save()
    x.globalAlpha = al
    x.strokeStyle = col
    x.lineWidth = w * K
    x.lineCap = 'round'
    x.lineJoin = 'round'
    x.beginPath()
    l.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)))
    x.stroke()
    x.restore()
  }
  const omb = mix(
      pk.map((v, i) => v * [0.72, 0.6, 0.56][i]),
      [120, 40, 50],
      0.12,
    ),
    luc = add(pk, [26, 24, 18]),
    ros = [pk[0] * 1.04, pk[1] * 0.72, pk[2] * 0.7]
  x.fillStyle = css(pk)
  x.fillRect(0, 0, T, T)
  const mid = (a, b, t = 0.5) => {
    const A = p(a),
      B = p(b)
    return [lerp(A[0], B[0], t), lerp(A[1], B[1], t)]
  }
  // volumi dipinti
  mac(p(151), 0.3, 0.13, luc, 0.55)
  mac(p(195), 0.05, 0.16, luc, 0.6)
  mac(p(199), 0.1, 0.06, luc, 0.4)
  for (const [a, b] of [
    [50, 205],
    [280, 425],
  ]) {
    s.teschio || mac(mid(a, b, 0.3), 0.15, 0.11, donna ? [pk[0] * 1.06, pk[1] * 0.68, pk[2] * 0.76] : ros, donna ? 0.55 : 0.62)
    mac(p(a == 50 ? 117 : 346), 0.1, 0.05, luc, 0.4)
  }
  for (const l of [
    [127, 234, 93, 132, 58, 172],
    [356, 454, 323, 361, 288, 397],
  ])
    l.forEach((i) => mac(p(i), 0.09, 0.13, omb, donna ? 0.25 : 0.5))
  for (const [a, b, e] of [
    [193, 55, 133],
    [417, 285, 362],
  ]) {
    mac(mid(a, e, 0.5), 0.05, 0.08, omb, 0.7)
  }
  s.teschio || mac(p(4), 0.07, 0.06, ros, 0.65)
  mac([p(4)[0] - 0.012 * K, p(4)[1] - 0.022 * K], 0.03, 0.025, add(luc, [20, 20, 20]), 0.7)
  for (const i of [48, 278]) mac(p(i), 0.04, 0.05, omb, 0.6)
  mac(p(18), 0.11, 0.035, omb, 0.6)
  const B = s.bs,
    bv = (k) => ((B[k + 'Left'] || 0) + (B[k + 'Right'] || 0)) / 2 || B[k] || 0,
    ruga = css(omb, 0.86)
  if (!s.teschio && (!donna || forte > 0.5)) {
    // rughe solo se la smorfia le fa; alle donne solo se è forte, e leggere
    const piano = donna ? 0.45 : 1
    const su = piano * Math.max(B.browInnerUp || 0, B.browOuterUpLeft || 0, B.browOuterUpRight || 0)
    if (su > 0.25)
      for (const [l, k] of [
        [[104, 69, 108, 151, 337, 299, 333], 1],
        [[103, 67, 109, 10, 338, 297, 332], 0.0],
      ])
        if (k)
          for (const dy of [-0.028, 0.018, 0.062])
            tr(
              l.map((i) => {
                const q = p(i)
                return [q[0] * 0.98 + 0.02 * T * 0.42, q[1] - dy * K]
              }),
              0.009,
              ruga,
              clamp(su * 1.1 - 0.1) * 0.75,
            )
    const gi = piano * (donna ? Math.max(...sm.giu) : Math.max(bv('browDown'), ...(sm?.giu || [0])))
    if (gi > 0.2)
      for (const [a, b] of [
        [107, 9],
        [336, 9],
      ])
        tr([mid(a, b, 0.45), mid(a == 107 ? 55 : 285, 168, 0.45)], 0.012, ruga, clamp(gi * 1.5))
    const ar = piano * bv('noseSneer')
    if (ar > 0.15)
      for (const dy of [0, 0.035, 0.07])
        tr(
          [
            [p(193)[0], p(193)[1] + dy * K],
            [p(6)[0], p(6)[1] - 0.01 * K + dy * K],
            [p(417)[0], p(417)[1] + dy * K],
          ],
          0.008,
          ruga,
          clamp(ar * 1.6) * 0.7,
        )
    const na = clamp(Math.max(bv('mouthSmile'), bv('noseSneer'), B.jawOpen || 0, bv('mouthUpperUp')) * 1.2)
    for (const l of [
      [129, 206, 216, 212],
      [358, 426, 436, 432],
    ])
      tr(l.map(p), 0.013, ruga, na < 0.45 ? 0 : (na - 0.35) * 0.7 * piano)
    for (const [a, b, cc] of [
      [133, 120, 117],
      [362, 349, 346],
    ])
      tr([mid(a, b, 0.45), mid(b, cc, 0.35)], 0.01, ruga, 0.18)
  }
  // barba
  if (s.barba) {
    const bc = mix(s.capelli, s.sopr, 0.4).map((v) => v * 1.05),
      lb = (l) => l.map(p),
      al = lerp(0.62, 0.95, s.barba)
    const sag = [
      ...[127, 234].map((i) => p(i)),
      mid(234, 227, 0.4),
      mid(132, 123, 0.35),
      mid(58, 187, 0.42),
      mid(192, 207, 0.55),
      mid(214, 206, 0.35),
      mid(216, 92, 0.3),
      p(165),
      mid(167, 98, 0.35),
      mid(164, 2, 0.4),
      mid(393, 327, 0.35),
      p(391),
      mid(436, 322, 0.3),
      mid(434, 426, 0.35),
      mid(416, 427, 0.55),
      mid(288, 411, 0.42),
      mid(361, 352, 0.35),
      mid(454, 447, 0.4),
      p(454),
      p(356),
    ]
    const giu = [
      [p(356)[0] + 30, T],
      [p(127)[0] - 30, T],
    ]
    x.save()
    x.globalAlpha = al * 0.55
    poli([...sag, ...giu], css(bc))
    x.globalAlpha = al
    const cx = p(164)[0],
      cy = p(17)[1]
    poli(
      [...sag, ...giu].map(([a, b], i) => [lerp(a, cx, 0.05), b + 0.022 * K]),
      css(bc),
    )
    x.globalAlpha = 0.5
    const r = rng(9)
    poli([...sag, ...giu].map(([a, b]) => [lerp(a, cx, 0.06), b + 0.03 * K]))
    x.clip()
    for (let i = 0; i < 210; i++) {
      const X = r() * T,
        Y = p(2)[1] + r() * (T - p(2)[1])
      x.strokeStyle = r() < 0.5 ? css(bc, 0.6) : css(add(bc, [26, 20, 14]), 1.25)
      x.lineWidth = 1.3
      x.beginPath()
      x.moveTo(X, Y)
      x.lineTo(X + (X - cx) * 0.05 + (r() - 0.5) * 3, Y + 7 + r() * 6)
      x.stroke()
    }
    x.restore()
    // zona nuda sotto il labbro
    mac(p(18), 0.05, 0.022, pk, 0.8)
  }
  if (s.teschio) return teschioT(x, c, p, K, mac, poli, tr, s)
  // sopracciglia: due cunei
  for (const [su, gi] of [
    [
      [70, 63, 105, 66, 107],
      [55, 65, 52, 53, 46],
    ],
    [
      [300, 293, 334, 296, 336],
      [285, 295, 282, 283, 276],
    ],
  ]) {
    const a = [...su, ...gi].map(p),
      m = a.reduce((t, q) => [t[0] + q[0] / 10, t[1] + q[1] / 10], [0, 0])
    poli(
      // Da donna sottili e ad arco: la coda si assottiglia e sale.
      a.map((q) => (donna ? [lerp(m[0], q[0], 1.08), lerp(m[1], q[1], 0.62) - (0.022 + 0.018 * clamp(Math.abs(q[0] - p(9)[0]) / (0.28 * K))) * K] : [lerp(m[0], q[0], 1.04), lerp(m[1], q[1], 1.2)])),
      css(donna ? mix(s.sopr, s.capelli, 0.45) : s.sopr, donna ? 0.8 : 0.95),
    )
    donna || tr(su.map(p), 0.006, css(s.sopr, 0.6), 0.7)
  }
  // occhi
  ;[
    [[33, 246, 161, 160, 159, 158, 157, 173, 133], [155, 154, 153, 145, 144, 163, 7], 33, 133, s.occ[0]],
    [[362, 398, 384, 385, 386, 387, 388, 466, 263], [249, 390, 373, 374, 380, 381, 382], 362, 263, s.occ[1]],
  ].forEach(([su, gi, i0, i1, e], lato) => {
    const A = p(i0),
      B_ = p(i1),
      L = L2(A, B_),
      ux = (B_[0] - A[0]) / L,
      uy = (B_[1] - A[1]) / L,
      m = [(A[0] + B_[0]) / 2, (A[1] + B_[1]) / 2],
      sgr = sm?.sgranati[lato] || 0,
      G = (q) => [lerp(m[0], q[0], (donna ? 1.32 : 1.28) + 0.1 * sgr), lerp(m[1], q[1], (donna ? 1.54 : 1.46) + 0.95 * sgr)],
      sup = su.map(p).map(G),
      inf = gi.map(p).map(G)
    if (donna) mac([m[0], Math.min(...sup.map((q) => q[1])) - 0.012 * K], 0.12, 0.05, [158, 96, 132], 0.5)
    if (sm?.chiusi[lato]) {
      // Occhio chiuso: palpebra strizzata, una riga spessa e le grinze di lato.
      const f = i0 == 33 ? -1 : 1,
        arco = Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * 2 - 1; return [m[0] + t * L * 0.66, m[1] + (0.035 - 0.05 * t * t) * K] })
      mac(m, 0.14, 0.075, mix(pk, omb, 0.35), 0.8)
      tr(arco, donna ? 0.026 : 0.022, '#1c1014')
      tr(arco.map((q) => [q[0], q[1] - 0.045 * K]), 0.008, ruga, 0.7)
      tr(arco.slice(2, 7).map((q) => [q[0], q[1] + 0.04 * K]), 0.008, ruga, 0.7)
      const b = [m[0] + f * L * 0.78, m[1] + 0.005 * K]
      for (const a of [-0.045, 0, 0.045]) tr([[b[0], b[1] + a * 0.5 * K], [b[0] + f * 0.055 * K, b[1] + a * 1.4 * K]], 0.008, ruga, 0.75)
      if (donna) for (const i of [0, 2, 4, 6, 8]) tr([arco[i], [arco[i][0] + ((i - 4) / 4) * 0.022 * K, arco[i][1] + 0.04 * K]], 0.009, '#1c1014')
      return
    }
    x.save()
    poli([...sup, ...inf], '#f3efe6')
    x.clip()
    const X = A[0] + ux * L * e.t - uy * L * e.h,
      Y = A[1] + uy * L * e.t + ux * L * e.h,
      r = clamp(e.r, 0.2, 0.29) * L * 1.08 * (1 - 0.18 * sgr)
    const ch = mix(e.c, [96, 62, 36], 0.45).map((v) => clamp(v * 1.25, 0, 255))
    x.fillStyle = css(ch, 0.55)
    x.beginPath()
    x.arc(X, Y, r, 0, 7)
    x.fill()
    x.fillStyle = css(ch, 1.15)
    x.beginPath()
    x.arc(X, Y, r * 0.82, 0, 7)
    x.fill()
    x.fillStyle = '#08060a'
    x.beginPath()
    x.arc(X, Y, r * 0.46, 0, 7)
    x.fill()
    x.fillStyle = '#fff'
    x.beginPath()
    x.arc(X - r * 0.35, Y - r * 0.4, r * 0.24, 0, 7)
    x.fill()
    x.save()
    x.globalAlpha = 0.32
    x.strokeStyle = '#3a2430'
    x.lineWidth = 0.045 * K
    x.beginPath()
    sup.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)))
    x.stroke()
    x.restore()
    x.restore()
    tr(sup, donna ? 0.022 : 0.02, '#1c1014')
    if (donna) {
      // Riga allungata e ciglia, verso l'esterno: l'angolo esterno è il primo punto a sinistra e l'ultimo a destra.
      const fuori = i0 == 33 ? sup : [...sup].reverse(),
        v = i0 == 33 ? -1 : 1
      poli([[fuori[2][0], fuori[2][1] - 0.012 * K], [fuori[0][0] + v * 0.052 * K, fuori[0][1] - 0.05 * K], [fuori[0][0], fuori[0][1] + 0.012 * K]], '#1c1014')
      for (const [i, l] of [[1, 0.042], [2, 0.04], [3, 0.032]]) tr([fuori[i], [fuori[i][0] + v * l * 0.75 * K, fuori[i][1] - l * K]], 0.009, '#1c1014')
    }
    tr([sup[sup.length - 1], ...inf, sup[0]], 0.008, css(omb, 0.6), 0.8)
    tr(
      sup.map((q) => [lerp(m[0], q[0], 1.06), q[1] - 0.035 * K]),
      0.008,
      ruga,
      0.65,
    )
  })
  // narici
  for (const [a, b] of [
    [98, 2],
    [327, 2],
  ]) {
    const q = mid(a, b, 0.42)
    x.fillStyle = css(omb, 0.42)
    x.save()
    x.translate(q[0], q[1] - 0.012 * K)
    x.rotate(a == 98 ? -0.35 : 0.35)
    x.beginPath()
    x.ellipse(0, 0, 0.026 * K, 0.014 * K, 0, 0, 7)
    x.fill()
    x.restore()
  }
  // bocca
  const LS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291],
    LI = [375, 321, 405, 314, 17, 84, 181, 91, 146],
    IS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308],
    II = [324, 318, 402, 317, 14, 87, 178, 88, 95]
  if (donna) {
    // Rossetto, e labbra un poco più piene del vero.
    const c0 = mid(13, 14),
      rosso = mix(s.labbra, [204, 62, 88], 0.45)
    s = { ...s, labbra: rosso }
    poli([...LS, ...LI].map(p).map((q) => [lerp(c0[0], q[0], 0.99), lerp(c0[1], q[1], 1.14)]), css(rosso))
  }
  poli([...LS, ...LI].map(p), css(s.labbra))
  poli([...LS.map(p), ...[...IS].reverse().map(p)], css(s.labbra, 0.84))
  mac(mid(17, 14, 0.45), 0.06, 0.018, add(s.labbra, [60, 50, 50]), 0.7)
  const bocca = [...IS, ...II].map(p)
  if (s.gap > 0.018) {
    x.save()
    poli(bocca, '#2a080e')
    x.clip()
    const yM = p(13)[1],
      yL = p(14)[1],
      h = yL - yM
    const den = (alto) => {
      const l = IS.map(p),
        l2 = [...II].reverse().map(p)
      const F = alto ? (s.denti > 0.5 ? 0.66 : 0.46) : 0.3
      const bordo = l.map((q, i) => [q[0], lerp(q[1], (l2[clamp(i - 1, 0, 8)] || q)[1], F)])
      poli([...l, ...[...bordo].reverse()], '#f6f1e2')
      const x0 = l[0][0],
        x1 = l[l.length - 1][0],
        n = 7
      for (let i = 1; i < n; i++) {
        const X = lerp(x0, x1, i / n)
        tr(
          [
            [X, yM - 20],
            [X, lerp(yM, yL, F)],
          ],
          0.005,
          '#8e8478',
          0.8,
        )
      }
      tr(bordo, 0.007, '#6a5048', 0.8)
    }
    if (s.denti > 0.12) den(true)
    if (s.denti > 0.5) {
      const l = [...II].reverse().map(p)
      poli(
        [[p(78)[0], lerp(p(78)[1], yL, 0.72)], ...l.map((q) => [q[0], lerp(yM, q[1], 0.72)]), [p(308)[0], yL], ...[...l].reverse()],
        '#e9e2d0',
      )
    } else if (s.gap > 0.07) mac([p(14)[0], p(14)[1]], 0.1, 0.035, [214, 84, 88], 1)
    x.restore()
  }
  tr([...IS].map(p), 0.009, css(s.labbra, 0.34))
  if (s.gap > 0.018) tr([p(308), ...II.map(p), p(78)], 0.007, css(s.labbra, 0.45))
  return c
}
function teschioT(x, c, p, K, mac, poli, tr, s) {
  const n = '#1a130e',
    o2 = [120, 96, 62]
  for (const l of [
    [33, 133],
    [263, 362],
  ]) {
    const a = p(l[0]),
      b = p(l[1]),
      m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.01 * K],
      q = l[0] == 33 ? 1 : -1
    mac(m, 0.17, 0.15, o2, 0.9)
    poli(
      [
        [-0.105, -0.05],
        [-0.04, -0.095],
        [0.055, -0.085],
        [0.095, -0.02],
        [0.075, 0.06],
        [0.0, 0.095],
        [-0.08, 0.06],
      ].map(([u, v]) => [m[0] + q * u * K, m[1] + v * K]),
      n,
    )
  }
  const N = p(4)
  mac(N, 0.09, 0.12, o2, 0.8)
  poli(
    [
      [0, -0.13],
      [0.05, -0.02],
      [0.062, 0.05],
      [0.02, 0.035],
      [0, 0.0],
      [-0.02, 0.035],
      [-0.062, 0.05],
      [-0.05, -0.02],
    ].map(([u, v]) => [N[0] + u * K, N[1] + v * K]),
    n,
  )
  const m = p(13)
  mac([m[0] - 0.21 * K, m[1] - 0.05 * K], 0.08, 0.15, o2, 0.85)
  mac([m[0] + 0.21 * K, m[1] - 0.05 * K], 0.08, 0.15, o2, 0.85)
  x.fillStyle = '#3a2a1c'
  x.beginPath()
  x.roundRect(m[0] - 0.16 * K, m[1] - 0.055 * K, 0.32 * K, 0.125 * K, 0.03 * K)
  x.fill()
  for (const r of [0, 1])
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? '#efe4c4' : '#f8f0d8'
      x.beginPath()
      x.roundRect(m[0] + (-0.148 + i * 0.0372) * K, m[1] + (r ? 0.012 : -0.048) * K, 0.034 * K, 0.052 * K, 0.008 * K)
      x.fill()
    }
  tr([p(103), [p(151)[0] - 0.05 * K, p(151)[1] - 0.03 * K], [p(151)[0] + 0.03 * K, p(151)[1] - 0.05 * K], p(332)], 0.006, css(o2, 0.9), 0.5)
  return c
}
// ---------------------------------------------------------------- testa
export function testa(s) {
  const V = s.V.map((v) => [...v]),
    pk = s.pelle
  if (s.teschio) {
    for (const [c, sg] of [
      [33, -1],
      [263, 1],
    ]) {
    }
    for (const i of [205, 425, 187, 411, 207, 427, 214, 434, 216, 436, 206, 426, 50, 280]) V[i][2] -= 0.045
    for (const i of [4, 45, 275, 195, 220, 440, 2, 98, 327, 48, 278, 129, 358]) V[i][2] -= 0.085
    for (const i of [160, 158, 153, 144, 33, 133, 385, 387, 380, 373, 263, 362]) V[i][2] -= 0.05
    for (const i of [132, 58, 172, 136, 361, 288, 397, 365]) V[i][0] *= 0.86
  }
  const usati = [...new Set(TRI.flat())],
    pos = new Map(usati.map((i, k) => [i, k])),
    pp = usati.map((i) => V[i]),
    uv = pp.map(U)
  const face = new THREE.Mesh(
    sfaccia(
      pp,
      uv,
      TRI.map((t) => t.map((i) => pos.get(i))),
      s.o.donna ? 0.75 : 0.35,
    ),
    mat(T3(dipingi(s)), { aff: 0, em: 0.22 }),
  )
  const ov = OVALE.map((i) => V[i]),
    xs = ov.map((v) => v[0]),
    w = (Math.max(...xs) - Math.min(...xs)) / 2,
    cx = (Math.max(...xs) + Math.min(...xs)) / 2,
    top = V[10][1],
    bot = V[152][1]
  const n = ov.length
  const sm = liscio(
      mix(
        pk,
        pk.map((v, i) => v * [0.86, 0.78, 0.74][i]),
        0.35,
      ),
    ),
    g = grp(face)
  // cranio: tre anelli dietro l'ovale del viso
  const an = (z, kx, ky, su) =>
    ov.map((v) => {
      const y = v[1] - -0.12
      return [cx + (v[0] - cx) * kx, -0.12 + y * ky + (y > 0 ? su * clamp(y / 0.4) : 0), z]
    })
  const loft = (A, m, chiudi, uvk) => {
    const p = A.flat(),
      ix = [],
      u = [],
      N = A[0].length
    for (let r = 0; r < A.length; r++) for (let i = 0; i < N; i++) u.push([(i / N) * 3, r / (A.length - 1)])
    for (let r = 0; r < A.length - 1; r++)
      for (let i = 0; i < N; i++) {
        const a = r * N + i,
          b = r * N + ((i + 1) % N),
          c = a + N,
          d = b + N
        ix.push([a, c, b], [b, c, d])
      }
    if (chiudi) {
      const k = p.length,
        L = A[A.length - 1]
      p.push(L.reduce((t, q) => [t[0] + q[0] / N, t[1] + q[1] / N, t[2] + q[2] / N], [0, 0, -0.06]))
      u.push([0.5, 1])
      for (let i = 0; i < N; i++) ix.push([(A.length - 1) * N + i, k, (A.length - 1) * N + ((i + 1) % N)])
    }
    return new THREE.Mesh(sfaccia(p, u, ix, 0.3), m)
  }
  const cal = ov.map((v) => [v[0], v[1], v[2]])
  const ret = s.cappello && s.nHair < 0.05 && !s.o.calvo
  g.add(loft([cal, an(-0.42, 1.07, 0.98, 0.13), an(-0.7, 0.98, 0.86, 0.12), an(-0.93, 0.62, 0.55, 0.05)], sm, 1))
  // Con la coda i capelli tirati indietro sono questo guscio.
  if (ret || (s.o.donna && !s.teschio)) g.add(loft([an(-0.44, 1.1, 1, 0.13), an(-0.7, 1.06, 0.95, 0.12), an(-0.98, 0.68, 0.62, 0.05)], setole(s.capelli), 1))
  if (s.smorfia?.lingua && !s.teschio) {
    // Lingua: esce dalla bocca, gira sul labbro e pende sul mento.
    const [lx, ly, lz] = V[14],
      basso = V[17][1],
      P = [
        [ly + 0.035, lz - 0.05, 0.06, 0.018],
        [ly + 0.02, V[17][2] + 0.045, 0.078, 0.026],
        [basso - 0.03, V[17][2] + 0.075, 0.084, 0.026],
        [basso - 0.12, V[17][2] + 0.065, 0.082, 0.024],
        [basso - 0.18, V[17][2] + 0.05, 0.06, 0.02],
        [basso - 0.205, V[17][2] + 0.04, 0.02, 0.01],
      ],
      N_ = 8,
      p = P.flatMap(([y, z, rx, rz]) => Array.from({ length: N_ }, (_, i) => { const a = (i / N_) * 2 * PI; return [lx + Math.cos(a) * rx, y, z + Math.sin(a) * rz] })),
      ix = []
    for (let r = 0; r < P.length - 1; r++) for (let i = 0; i < N_; i++) {
      const a = r * N_ + i, b = r * N_ + ((i + 1) % N_)
      ix.push([a, b, a + N_], [b, b + N_, a + N_])
    }
    g.add(new THREE.Mesh(sfaccia(p, null, ix, 0.5), liscio([232, 96, 116], { em: 0.15 })))
    const solco = P.slice(1, 5).flatMap(([y, z, , rz]) => [[lx - 0.007, y, z + rz + 0.004], [lx + 0.007, y, z + rz + 0.004]])
    g.add(new THREE.Mesh(sfaccia(solco, null, [0, 2, 4].flatMap((a) => [[a, a + 2, a + 1], [a + 1, a + 2, a + 3]]), 0), liscio([168, 48, 74])))
  }
  // orecchie
  // Sotto i capelli sciolti le orecchie non si vedono, e bucherebbero le ciocche.
  if (!s.teschio && !(s.o.donna && s.taglio != 'raccolti'))
    for (const q of [-1, 1]) {
      const e = V[q < 0 ? 234 : 454],
        X = e[0] + q * 0.012,
        Y = e[1] - 0.0,
        Z = e[2] - 0.07
      const p = [
        [X, Y + 0.13, Z + 0.02],
        [X + q * 0.075, Y + 0.15, Z - 0.05],
        [X + q * 0.085, Y + 0.03, Z - 0.07],
        [X + q * 0.03, Y - 0.13, Z - 0.01],
        [X - q * 0.0, Y - 0.1, Z + 0.03],
        [X + q * 0.03, Y + 0.03, Z],
      ]
      const I = [
        [0, 5, 1],
        [1, 5, 2],
        [2, 5, 3],
        [3, 5, 4],
        [4, 5, 0],
      ]
      g.add(
        new THREE.Mesh(
          sfaccia(p, null, q < 0 ? I.map((t) => [t[0], t[2], t[1]]) : I, 0),
          liscio(mix(pk, [pk[0], pk[1] * 0.7, pk[2] * 0.66], 0.3)),
        ),
      )
    }
  // capelli: guscio che segue la sagoma misurata nella foto
  const alt = an(-0.42, 1.07, 0.98, 0.13)
  if (s.o.donna && !s.teschio) g.add(chioma({ V, w, cx, top, bot, colore: s.capelli, taglio: s.taglio || 'medi', frangia: s.frangia }))
  else if (s.sag && s.nHair > 0.03 && !s.o.calvo) {
    const hm = setole(s.capelli),
      N = s.sag[0].length,
      [HL, HR] = s.sag
    const lisc = (H) => {
      const v = H.map((h, k) => ({ i: h.in_, o: h.out, f: h.fuori }))
      return v
    }
    const SX = lisc(HL),
      DX = lisc(HR)
    // raggio del cranio in direzione an
    const rag = (a, q, A) => {
      let b = 0,
        d = 9
      for (const v of A) {
        const e = Math.abs(
          Math.atan2((Math.abs(v[0] - cx) / 0.86) * (Math.sign(v[0] - cx) == q || Math.abs(v[0] - cx) < 0.02 ? 1 : -1), v[1] - s.cen[1]) -
            a,
        )
        if (e < d) {
          d = e
          b = Math.hypot((v[0] - cx) / 0.86, v[1] - s.cen[1])
        }
      }
      return b
    }
    const col = []
    const giro = [...Array(N).keys()]
      .map((k) => [k, -1])
      .reverse()
      .concat([...Array(N - 1).keys()].map((k) => [k + 1, 1]))
    let ult = SX.concat(DX)
    const fine = (q) => {
      const H = q < 0 ? SX : DX
      let f = 0
      for (let k = 0; k < N; k++)
        if ((H[k].o != null && H[k].o > rag(s.ang(k), q, alt) - 0.03) || k < 5) f = k
        else break
      return f
    }
    const fL = fine(-1),
      fR = fine(1)
    for (const [k, q] of giro) {
      const H = (q < 0 ? SX : DX)[k],
        f = q < 0 ? fL : fR,
        a = s.ang(k),
        rs = rag(a, q, alt),
        rv = rag(a, q, ov)
      if (k > f) continue
      const lungo = k >= 8
      let o_ = H.o == null || (H.f && H.o < rs + 0.05) ? rs + 0.055 : clamp(H.o, rs + 0.03, rs + (lungo ? 0.42 : 0.24)),
        i_ = H.i == null ? rv - 0.03 : clamp(H.i, rv - 0.2, rv + 0.02)
      const D = (r) => [cx + Math.sin(a) * q * r * 0.86, s.cen[1] + Math.cos(a) * r]
      const zf = (r) => {
        const u = clamp((rv - r) / 0.25)
        return lerp(k < 2 ? -0.0 : -0.13 - 0.0 * k, 0.035, u)
      }
      let zi = (k <= 4 ? lerp(V[10][2], V[q < 0 ? 21 : 251][2], k / 4) : lerp(V[q < 0 ? 21 : 251][2], -0.36, clamp((k - 4) / 3))) + 0.035
      if (i_ < rv - 0.04 && k < 5) zi += 0.05
      col.push([
        [...D(i_), zi],
        [...D(lerp(i_, o_, 0.6)), zi - 0.02 - (k < 5 ? 0.0 : 0.05)],
        [...D(o_), lerp(zi, -0.42, 0.62)],
        [...D(lerp(rs, o_, 0.75)), -0.66],
        [...D(rs * 0.72 + 0.05), -1.0],
      ])
    }
    const C = col.length,
      p = col.flat(),
      u = [],
      ix = []
    col.forEach((c, i) => c.forEach((_, j) => u.push([i / 3, j / 4])))
    for (let i = 0; i < C - 1; i++)
      for (let j = 0; j < 4; j++) {
        const a = i * 5 + j,
          b = a + 1,
          c = a + 5,
          d = c + 1
        ix.push((i + j) % 2 ? [a, c, b] : [a, c, d], (i + j) % 2 ? [b, c, d] : [a, d, b])
      }
    const k0 = p.length
    p.push([cx, -0.05, -1.06])
    u.push([0.5, 1])
    for (let i = 0; i < C - 1; i++) ix.push([i * 5 + 4, (i + 1) * 5 + 4, k0])
    const hh = new THREE.Mesh(
      sfaccia(
        p,
        u,
        ix.map((t) => [t[0], t[1], t[2]]),
        0.2,
      ),
      hm,
    )
    g.add(hh)
  }
  if (s.cappello && !s.o.calvo) {
    const h = s.cappello,
      f = liscio(h.fascia),
      b = liscio(h.fascia.map((v) => v * 0.86)),
      al = liscio(h.alto)
    const y0 = top - 0.05,
      E = 1.16,
      cor = (r, y, z0 = -0.42) =>
        Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * 2 * PI
          return [cx + Math.cos(a) * w * r, y + Math.sin(a) * -0.05, z0 + Math.sin(a) * 0.5 * r]
        })
    g.add(
      loft([cor(E, y0 - 0.02), cor(E, y0 + 0.12)], f),
      loft([cor(E * 0.97, y0 + 0.12), cor(E * 0.86, y0 + 0.25), cor(E * 0.45, y0 + 0.34)], b, 1),
    )
    if (h.h > 0.27) {
      const hh = clamp(h.h + 0.05, 0.35, 0.75),
        fr = (() => {
          if (!h.mosaico) return al
          const k = cv(112, 96),
            x = k.getContext('2d')
          x.fillStyle = css(h.alto)
          x.fillRect(0, 0, 112, 96)
          const m = h.mosaico,
            k2 = cv(m.W, m.H),
            y = k2.getContext('2d'),
            d = y.createImageData(m.W, m.H),
            viv = (c) => {
              const l = lum(c),
                e = Math.max(...c) - Math.min(...c) < 34
              return c.map((v) => clamp(l + (v - l) * (e ? 0.4 : 1.45) + (e && l > 140 ? 46 : 16), 0, 255))
            },
            C = m.C.map(viv)
          m.i.forEach((c, q) => d.data.set([...C[c], 255], q * 4))
          y.putImageData(d, 0, 0)
          x.imageSmoothingQuality = 'high'
          x.drawImage(k2, 0, 0, 112, 96)
          x.strokeStyle = css(h.alto, 1.15)
          x.lineWidth = 7
          x.strokeRect(0, 0, 112, 96)
          return mat(T3k(k), { aff: 0, em: 0.2 })
        })(),
        q = new THREE.Mesh(new THREE.BoxGeometry(0.52, hh, 0.05), [al, al, al, al, fr, al])
      q.position.set(cx, y0 + 0.1 + hh / 2, 0.12)
      q.rotation.x = -0.1
      g.add(q)
      g.userData.insegna = q
    }
  }
  if (s.occhiali) {
    const om = liscio(s.occhiali.map((v) => v * 1.05)),
      su = s.teschio ? 0.36 : 0
    const lente = (i0, i1, q) => {
      const a = V[i0],
        b = V[i1],
        mx = (a[0] + b[0]) / 2 + q * 0.012,
        my = (a[1] + b[1]) / 2 - 0.015 + su,
        r = Math.abs(b[0] - a[0]) * 0.5 + 0.062,
        z = Math.max(V[195][2] - 0.03, (a[2] + b[2]) / 2 + 0.09) + (s.teschio ? 0.07 : 0),
        N = 8,
        p = [],
        ix = []
      for (let k = 0; k < N; k++) {
        const an = (k / N) * 2 * PI + PI / 8,
          rx = r * (s.teschio ? 1.12 : 1),
          ry = r * (s.teschio ? 0.68 : 0.92)
        for (const [e, dz] of [
          [1, 0],
          [0.84, 0.012],
          [0.84, -0.02],
          [1, -0.02],
        ])
          p.push([
            mx + Math.cos(an) * rx * e,
            my + Math.sin(an) * ry * e,
            z + dz - Math.abs(Math.cos(an)) * (Math.sign(Math.cos(an)) == q ? 0.05 : 0),
          ])
      }
      for (let k = 0; k < N; k++)
        for (let j = 0; j < 4; j++) {
          const A = k * 4 + j,
            B = k * 4 + ((j + 1) % 4),
            C = ((k + 1) % N) * 4 + j,
            D = ((k + 1) % N) * 4 + ((j + 1) % 4)
          ix.push([A, C, B], [B, C, D])
        }
      g.add(new THREE.Mesh(sfaccia(p, null, ix, 0.1), om))
      return [mx, my, z, r]
    }
    const A = lente(33, 133, -1),
      B = lente(362, 263, 1)
    const ba = (a, b, t = 0.02) => {
      const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),
        m = new THREE.Mesh(new THREE.BoxGeometry(t, t * 1.3, d.length()), om)
      m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
      m.lookAt(0, 0, 0)
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize())
      g.add(m)
    }
    ba([A[0] + A[3] * 0.94, A[1] + 0.02, A[2]], [B[0] - B[3] * 0.94, B[1] + 0.02, B[2]], 0.026)
    for (const [Q, q] of [
      [A, -1],
      [B, 1],
    ])
      ba([Q[0] + q * Q[3] * 0.97, Q[1] + 0.02, Q[2] - 0.05], [cx + q * w * 1.06, Q[1] + 0.03, -0.42], 0.024)
  }
  // Con la bocca spalancata la testa si alza solo in parte: il resto lo prende il mento.
  Object.assign(g.userData, { w, top, bot: bot + 0.1 * (s.smorfia?.bocca || 0), cx, face })
  return g
}
