// Personaggi in stile fine anni '90: corpo a pochi poligoni con ombre morbide, faccia vera stesa sulla testa.
import { THREE, PI, G, Stage, clamp, lerp, rng, mat, tex, grp, cv } from './motore.js'
import { analizza, daCartella } from './volto.js'
export { daCartella }
import VO from './volto.json'
const M = VO.m,
  ORL = VO.ov
const LAB = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95],
  OC1 = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
  OC2 = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]
const TRI = [
  ...VO.t,
  ...[LAB, OC1, OC2].flatMap((l) => {
    const o = []
    for (let i = 1; i < l.length / 2; i++) {
      const a = l[i - 1],
        b = l[i],
        c = l[l.length - i],
        d = l[(l.length - i + 1) % l.length]
      o.push([d, b, a], [d, c, b])
    }
    return o
  }),
]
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
const L2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const media = (d, S, f, st = 3) => {
  let r = 0,
    g = 0,
    b = 0,
    n = 0
  for (let j = 0; j < S; j += st)
    for (let i = 0; i < S; i += st)
      if (f(i / S, j / S)) {
        const o = (j * S + i) * 4
        r += d[o]
        g += d[o + 1]
        b += d[o + 2]
        n++
      }
  return n > 12 ? [r / n, g / n, b / n] : null
}
const css = (c, k = 1) => `rgb(${c.map((v) => clamp(v * k, 0, 255) | 0).join()})`
// Da foto a "scheda" del personaggio. o.ovale = volto indicato a mano se il riconoscimento non lo trova: {x,y,w,h,r} in frazioni della foto
export async function scheda(im, o = {}) {
  await im.decode()
  let a = o.ovale ? null : await analizza(im)
  if (!a && !o.ovale) return null
  if (!a) {
    const S = 512,
      e = o.ovale,
      W = im.naturalWidth,
      H = im.naturalHeight,
      fh = e.h * H,
      L = fh * 2.1,
      c = cv(S, S),
      x = c.getContext('2d', { willReadFrequently: true }),
      px = e.x * W - L / 2,
      py = e.y * H - L * 0.53
    x.fillStyle = '#888'
    x.fillRect(0, 0, S, S)
    x.drawImage(im, px, py, L, L, 0, 0, S, S)
    const sx = (e.w * W) / L / 0.76,
      sy = fh / L,
      cx = 0.5,
      cy = 0.53,
      R = ((e.r || 0) * PI) / 180
    const pt = M.map((p) => {
      const X = p[0] * sx,
        Y = -(p[1] + 0.215) * sy
      return [cx + X * Math.cos(R) - Y * Math.sin(R), cy + X * Math.sin(R) + Y * Math.cos(R), -p[2] * sy]
    })
    a = { foto: c, S, pt, mat: null, mask: null }
  }
  const S = a.S,
    x = a.foto.getContext('2d', { willReadFrequently: true }),
    d = x.getImageData(0, 0, S, S).data,
    P = a.pt,
    c0 = P[168],
    fh = L2(P[10], P[152])
  const R = a.mat
    ? [0, 1, 2].map((i) => [a.mat[i * 4], a.mat[i * 4 + 1], a.mat[i * 4 + 2]])
    : [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ] // righe = assi della testa visti dalla camera
  const cam = (p) => [(p[0] - c0[0]) / fh, (c0[1] - p[1]) / fh, -(p[2] - c0[2]) / fh],
    tes = (q) => R.map((r) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2]),
    inv = (q) => [0, 1, 2].map((j) => R[0][j] * q[0] + R[1][j] * q[1] + R[2][j] * q[2])
  const mk = (u, v) => {
    if (!a.mask || u < 0 || v < 0 || u >= 1 || v >= 1) return 0
    return a.mask.d[((v * a.mask.h) | 0) * a.mask.w + ((u * a.mask.w) | 0)]
  }
  const inFoto = (u, v) => {
    const q = (((v * S) | 0) * S + ((u * S) | 0)) * 4
    return !(Math.abs(d[q] - 136) < 2 && Math.abs(d[q + 1] - 136) < 2 && Math.abs(d[q + 2] - 136) < 2)
  }
  const vic = (u, v, k) => Math.abs(u - c0[0]) < k * fh && v > c0[1] - 1.0 * fh && v < c0[1] + 1.6 * fh
  const pelle = media(d, S, (u, v) => {
    const q = P[4]
    return Math.hypot(u - q[0], v - q[1]) < 0.3 * fh && (!a.mask || mk(u, v) == 3) && inFoto(u, v)
  }) || [215, 205, 180]
  const nCap = (() => {
    if (!a.mask) return 0
    let n = 0
    for (let j = 0; j < S; j += 4)
      for (let i = 0; i < S; i += 4) if (mk(i / S, j / S) == 1 && inFoto(i / S, j / S) && vic(i / S, j / S, 0.9)) n++
    return (n * 16) / S / S / fh / fh
  })()
  const hai = a.mask && nCap > 0.06 && media(d, S, (u, v) => mk(u, v) == 1 && inFoto(u, v) && vic(u, v, 0.9)),
    sopr = (() => {
      const q = [105, 66, 334, 296, 52, 282].map((i) => P[i])
      const l = []
      for (let j = 0; j < S; j += 2)
        for (let i = 0; i < S; i += 2)
          if (q.some((p) => Math.hypot(i / S - p[0], j / S - p[1]) < 0.05 * fh)) {
            const o = (j * S + i) * 4
            l.push([d[o] + d[o + 1] + d[o + 2], d[o], d[o + 1], d[o + 2]])
          }
      l.sort((a, b) => a[0] - b[0])
      const m = l.slice(0, (l.length * 0.2) | 0)
      return m.length ? [1, 2, 3].map((k) => m.reduce((t, v) => t + v[k], 0) / m.length) : null
    })(),
    capelli = o.capelli || hai || (a.mask && sopr ? sopr.map((v) => v * 1.1) : pelle.map((v) => v * 0.92))
  const veste = (a.mask && media(d, S, (u, v) => mk(u, v) == 4 && inFoto(u, v) && vic(u, v, 1.2))) || o.veste || [70, 70, 90]
  // immagine per le texture: contrasto e colori un po' spinti, 5 bit per canale, 176 pixel
  let buono
  const T = 176,
    tc = cv(T, T),
    tx = tc.getContext('2d', { willReadFrequently: true })
  tx.imageSmoothingQuality = 'high'
  tx.filter = 'contrast(1.12) saturate(1.22) brightness(1.06)'
  tx.drawImage(a.foto, 0, 0, T, T)
  tx.filter = 'none'
  const td = tx.getImageData(0, 0, T, T),
    B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const q = (j * T + i) * 4
      for (let c = 0; c < 3; c++)
        td.data[q + c] = Math.min(255, (Math.floor((td.data[q + c] / 255) * 31 + (B[(j & 3) * 4 + (i & 3)] + 0.5) / 16) / 31) * 255)
    }
  // fuori dal volto non deve restare lo sfondo: si allarga il colore della pelle vicina
  {
    const ok = new Uint8Array(T * T),
      e = o.ovale
    for (let j = 0; j < T; j++)
      for (let i = 0; i < T; i++) {
        const u = (i + 0.5) / T,
          v = (j + 0.5) / T,
          m = mk(u, v)
        ok[j * T + i] = (
          a.mask
            ? inFoto(u, v) && (m == 3 || m == 5 || m == 1 || m == 2)
            : Math.hypot(
                (u - 0.5) / (((0.4 * e.w * im.naturalWidth) / (e.h * im.naturalHeight) / 2.1 / 0.76) * 0.98),
                (v - 0.53) / (0.53 / 2.1),
              ) < 1
        )
          ? 1
          : 0
      }
    if (a.mask) {
      const e2 = ok.slice()
      for (let j = 0; j < T; j++)
        for (let i = 0; i < T; i++)
          if (
            e2[j * T + i] &&
            [
              [-4, 0],
              [4, 0],
              [0, -4],
              [0, 4],
            ].some(([f, g]) => !e2[(j + g) * T + i + f])
          )
            ok[j * T + i] = 0
    }
    buono = ok.slice()
    for (let k = 0; k < T; k++) {
      const agg = []
      for (let j = 1; j < T - 1; j++)
        for (let i = 1; i < T - 1; i++) {
          const w = j * T + i
          if (ok[w]) continue
          let n = 0,
            c = [0, 0, 0]
          for (const D of [-1, 1, -T, T, -T - 1, -T + 1, T - 1, T + 1])
            if (ok[w + D]) {
              n++
              for (let z = 0; z < 3; z++) c[z] += td.data[(w + D) * 4 + z]
            }
          if (n) agg.push([w, c[0] / n, c[1] / n, c[2] / n])
        }
      if (!agg.length) break
      for (const [w, A, B_, C] of agg) {
        td.data[w * 4] = A * 0.95 + pelle[0] * 0.05
        td.data[w * 4 + 1] = B_ * 0.95 + pelle[1] * 0.05
        td.data[w * 4 + 2] = C * 0.95 + pelle[2] * 0.05
        ok[w] = 1
      }
      if (k > 45) break
    }
  }
  // parti di pelle bruciate dal flash: si abbassano verso il colore medio, se no lo specchio le raddoppia
  const lp = Math.max(260, (pelle[0] + pelle[1] + pelle[2]) * 1.08),
    bruc = new Uint8Array(T * T),
    cappe =
      a.mask &&
      (() => {
        let n = 0
        for (let j = 0; j < S; j += 4) for (let i = 0; i < S; i += 4) if (mk(i / S, j / S) == 5 && j / S < P[10][1] + 0.05 * fh) n++
        return (n * 16) / S / S / fh / fh > 0.02
      })()
  if (a.mask)
    for (let j = 0; j < T; j++)
      for (let i = 0; i < T; i++) {
        const mm = mk((i + 0.5) / T, (j + 0.5) / T)
        if (mm != 3 && mm != 2) continue
        const q = (j * T + i) * 4,
          l = td.data[q] + td.data[q + 1] + td.data[q + 2],
          m = 1.18 * lp
        if (!hai && !cappe && l > 1.2 * lp && Math.min(td.data[q], td.data[q + 1], td.data[q + 2]) > 186) bruc[j * T + i] = 1
        if (l <= m) continue
        const k = (m + (l - m) * 0.35) / l,
          b = clamp((l - m) / (lp * 0.5)) * 0.35
        for (let c = 0; c < 3; c++) td.data[q + c] = lerp(td.data[q + c] * k, pelle[c] * 1.2, b)
      }
  tx.putImageData(td, 0, 0)
  // chioma: stessa foto, ma si vede solo dove ci sono capelli, orecchie, occhiali o cappello
  const hc = cv(T, T),
    hx = hc.getContext('2d', { willReadFrequently: true })
  const hd = hx.createImageData(T, T)
  const jaw = P[152][1]
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const u = (i + 0.5) / T,
        v = (j + 0.5) / T,
        q = (j * T + i) * 4,
        m = mk(u, v),
        lu = td.data[q] + td.data[q + 1] + td.data[q + 2],
        bru = (m == 1 && lu > 560 && capelli[0] + capelli[1] + capelli[2] < 420) || (a.mask && bruc[j * T + i] && m != 5),
        ok = !bru && inFoto(u, v) && vic(u, v, 0.85) && (m == 1 || (m == 5 && v < jaw) || (m == 3 && v < P[2][1] + 0.12 * fh))
      hd.data[q] = td.data[q]
      hd.data[q + 1] = td.data[q + 1]
      hd.data[q + 2] = td.data[q + 2]
      hd.data[q + 3] = ok ? 255 : 0
    }
  // solo cio' che e' attaccato alla testa
  {
    const vis = new Uint8Array(T * T),
      st = []
    for (let j = 0; j < T; j++)
      for (let i = 0; i < T; i++)
        if (hd.data[(j * T + i) * 4 + 3] && ORL.some((k) => Math.hypot(P[k][0] - (i + 0.5) / T, P[k][1] - (j + 0.5) / T) < 0.1 * fh)) {
          vis[j * T + i] = 1
          st.push(j * T + i)
        }
    while (st.length) {
      const q = st.pop(),
        i = q % T,
        j = (q / T) | 0
      for (const [f, g] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const I = i + f,
          J = j + g,
          w = J * T + I
        if (I >= 0 && J >= 0 && I < T && J < T && !vis[w] && hd.data[w * 4 + 3]) {
          vis[w] = 1
          st.push(w)
        }
      }
    }
    for (let q = 0; q < T * T; q++) if (!vis[q]) hd.data[q * 4 + 3] = 0
  }
  // bordo: colore dei vicini, cosi' non resta l'alone dello sfondo
  const A0 = hd.data.slice()
  for (let j = 1; j < T - 1; j++)
    for (let i = 1; i < T - 1; i++) {
      const q = (j * T + i) * 4
      if (!A0[q + 3]) {
        let n = 0,
          s = [0, 0, 0]
        for (const [f, g] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const w = ((j + g) * T + i + f) * 4
          if (A0[w + 3]) {
            n++
            for (let c = 0; c < 3; c++) s[c] += A0[w + c]
          }
        }
        if (n) for (let c = 0; c < 3; c++) hd.data[q + c] = s[c] / n
      }
    }
  hx.putImageData(hd, 0, 0)
  return {
    P,
    S,
    T,
    buono: (u, v) => u > 0 && v > 0 && u < 1 && v < 1 && buono[((v * T) | 0) * T + ((u * T) | 0)],
    fh,
    c0,
    R,
    cam,
    tes,
    inv,
    pelle,
    capelli,
    veste,
    tc,
    hc,
    rapata: !hai,
    mask: !!a.mask,
    yaw: a.mat ? Math.atan2(R[2][0], R[2][2]) : 0,
    roll: a.mat ? Math.atan2(R[1][0], R[1][1]) : 0,
    o,
  }
}
const T3 = (c, o = {}) => {
  const t = new THREE.CanvasTexture(c)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.generateMipmaps = false
  t.flipY = false
  return t
}
const geo = (p, uv, ix) => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2))
  g.setIndex(ix.flat())
  g.computeVertexNormals()
  return g
}
// Testa: volto alto 1, centro tra gli occhi, guarda verso +z
export function testa(s) {
  const V = s.P.map((p) => s.tes(s.cam(p)))
  const uv = s.P.map((p) => [p[0], p[1]])
  // il profilo lontano dalla camera nella foto e' schiacciato: si riporta verso il modello medio
  // le parti nascoste o fuori dalla foto prendono la meta' buona, specchiata
  const nz = (t) => {
    const [a, b, c] = t.map((i) => s.cam(s.P[i])),
      u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    return n[2] / (Math.hypot(...n) || 1)
  }
  const VV = [],
    UU = [],
    II = []
  TRI.forEach((t, k) => {
    const m = t.map((i) => MIR[i]),
      usa = s.mask && Math.abs(s.yaw) > 0.25 && (M[t[0]][0] + M[t[1]][0] + M[t[2]][0]) * Math.sign(s.yaw) > 0.001
    t.forEach((i, j) => {
      VV.push(V[i])
      UU.push(uv[usa ? m[j] : i])
    })
    II.push([k * 3, k * 3 + 1, k * 3 + 2])
  })
  const fg = geo(VV, UU, II)
  {
    const gg = geo(V, uv, TRI).attributes.normal,
      n = fg.attributes.normal
    TRI.forEach((t, k) => t.forEach((i, j) => n.setXYZ(k * 3 + j, gg.getX(i), gg.getY(i), gg.getZ(i))))
  }
  const face = new THREE.Mesh(fg, mat(T3(s.tc), { aff: 0.25, em: 0.45 }))
  const oxs = ORL.map((i) => V[i][0]),
    w = (Math.max(...oxs) - Math.min(...oxs)) / 2,
    cx = (Math.max(...oxs) + Math.min(...oxs)) / 2,
    top = V[10][1],
    bot = V[152][1]
  const hc = css(s.capelli),
    hm = mat(
      tex(32, 32, (x) => {
        x.fillStyle = hc
        x.fillRect(0, 0, 32, 32)
        for (let i = 0; i < 32; i++) {
          x.fillStyle = css(s.capelli, 0.8 + ((i * 7) % 5) * 0.1)
          x.fillRect(i, 0, 1, 32)
        }
      }),
      { aff: 0.1 },
    ),
    sm = mat(
      tex(4, 4, (x) => {
        x.fillStyle = css(s.pelle, 1.04)
        x.fillRect(0, 0, 4, 4)
      }),
      { aff: 0 },
    )
  const thick = s.rapata ? 0.03 : 0.09,
    rx = w * 1.02 + thick * 0.4,
    ry = (top + 0.13 + thick) * 1.0,
    cy = -0.02,
    rz = 0.47,
    cz = -0.49
  const sk = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), s.mask ? hm : sm)
  sk.scale.set(rx, ry - cy, rz)
  sk.position.set(cx, cy, cz)
  {
    const q = sk.geometry.attributes.position
    for (let i = 0; i < q.count; i++) {
      const y = cy + q.getY(i) * (ry - cy),
        z = cz + q.getZ(i) * rz
      if (y < top - 0.02 && z > -0.24) q.setZ(i, (-0.24 - cz) / rz)
    }
  }
  const nuca = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), sm)
  nuca.scale.set(w * 0.9, 0.5, 0.36)
  nuca.position.set(cx, -0.3, -0.5)
  const g = grp(face, sk, nuca)
  if (s.mask) {
    // calotta ritagliata: griglia sulla foto, profondita' dall'ellissoide del cranio
    const N = 18,
      p = [],
      u = [],
      ix = []
    const e0 = s.cam(s.c0)
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const a = i / N,
          b = j / N,
          q = s.cam([a, b, s.c0[2]])
        // interseca il raggio della camera con l'ellissoide (nel riferimento della testa)
        const o = s.tes([q[0], q[1], 0]),
          dir = s.tes([0, 0, 1]),
          C = [cx, cy, cz],
          E = [rx * 1.03, (ry - cy) * 1.03, rz * 1.03]
        let A = 0,
          Bq = 0,
          Cq = -1
        for (let k = 0; k < 3; k++) {
          const f = (o[k] - C[k]) / E[k],
            h = dir[k] / E[k]
          A += h * h
          Bq += 2 * f * h
          Cq += f * f
        }
        const D = Bq * Bq - 4 * A * Cq
        const mid = -Bq / (2 * A)
        let t = D > 0 ? mid + Math.sqrt(D) / (2 * A) : mid
        const over = D > 0 ? 0 : Math.min(0.5, Math.sqrt(Math.max(0, -D)) / (2 * A))
        t -= over * 0.2
        let bd = 9,
          bi = 0
        for (const k of ORL) {
          const e = s.cam(s.P[k]),
            dd = Math.hypot(e[0] - q[0], e[1] - q[1])
          if (dd < bd) {
            bd = dd
            bi = e[2]
          }
        }
        const kk = clamp(bd / 0.32)
        t = lerp(bi - 0.05, Math.max(t, bi - 0.45), kk * kk * (3 - 2 * kk))
        p.push([0, 1, 2].map((k) => o[k] + dir[k] * t))
        u.push([a, b])
      }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * (N + 1) + i
        ix.push([k, k + N + 1, k + 1], [k + 1, k + N + 1, k + N + 2])
      }
    g.add(new THREE.Mesh(geo(p, u, ix), mat(T3(s.hc), { aff: 0.1, em: 0.5 })))
  }
  if (!s.mask) {
    const oss = sm
    sk.material = oss
  }
  const collo = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.6, 12, 1), sm)
  collo.position.set(cx, bot - 0.05, -0.36)
  g.add(collo)
  g.userData = { w, top, bot, cx, face }
  return g
}
// ---- corpo
const seg = (r1, r2, h, m, sx = 1, sz = 1) => {
  const g = new THREE.CylinderGeometry(r1, r2, h, 12, 2)
  const o = new THREE.Mesh(g, m)
  o.scale.set(sx, 1, sz)
  o.position.y = -h / 2
  return o
}
const pal = (r, m, x = 0, y = 0, z = 0, s = [1, 1, 1]) => {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), m)
  o.position.set(x, y, z)
  o.scale.set(...s)
  return o
}
export const stoffa = (c, k = {}) =>
  mat(
    tex(64, 64, (x) => {
      x.fillStyle = css(c)
      x.fillRect(0, 0, 64, 64)
      const r = rng(k.seme || 3)
      for (let i = 0; i < 26; i++) {
        const y = r() * 64,
          X = r() * 64
        x.strokeStyle = r() < 0.5 ? css(c, 0.74) : css(c, 1.22)
        x.globalAlpha = 0.35
        x.lineWidth = 1 + r() * 2.5
        x.beginPath()
        x.moveTo(X, y)
        x.quadraticCurveTo(X + 8, y + 4, X + 10 + r() * 14, y + (r() - 0.4) * 18)
        x.stroke()
      }
      x.globalAlpha = 1
      k.f && k.f(x)
    }),
    { aff: 0.2 },
  )
export function corpo(s, o = {}) {
  const c = o.maglia || s.veste,
    p = o.calzoni || [52, 60, 92]
  const Tm = stoffa(c, { seme: 4, f: o.disegno }),
    Pm = stoffa(p, {
      seme: 9,
      f: (x) => {
        x.fillStyle = css(p, 0.6)
        x.fillRect(0, 0, 1.5, 64)
        x.fillRect(32, 0, 1.5, 64)
      },
    }),
    Sk = mat(
      tex(4, 4, (x) => {
        x.fillStyle = css(s.pelle, 1.04)
        x.fillRect(0, 0, 4, 4)
      }),
      { aff: 0 },
    ),
    Sh = stoffa(o.scarpe || [230, 230, 235], {
      f: (x) => {
        x.fillStyle = '#c02020'
        x.fillRect(0, 38, 64, 8)
      },
    }),
    Gu = o.guanti ? stoffa(o.guanti) : Sk,
    Cn = mat(
      tex(4, 4, (x) => {
        x.fillStyle = '#2a1c14'
        x.fillRect(0, 0, 4, 4)
      }),
    )
  const lat = (pts, m, sz) => {
    const g = new THREE.LatheGeometry(
      pts.map((q) => new THREE.Vector2(...q)),
      16,
    )
    const k = new THREE.Mesh(g, m)
    k.scale.z = sz
    return k
  }
  const don = o.donna ? 1 : 0,
    tr = lat(
      [
        [0, -0.02],
        [0.3 - don * 0.0, 0],
        [0.29 - don * 0.04, 0.12],
        [0.265 - don * 0.045, 0.3],
        [0.31 - don * 0.02, 0.5],
        [0.375 - don * 0.05, 0.68],
        [0.37 - don * 0.05, 0.78],
        [0.24, 0.88],
        [0.13, 0.93],
        [0, 0.94],
      ],
      Tm,
      0.62,
    )
  const pet = [pal(0.2, Tm, 0, 0.62, don ? 0.085 : 0.06, [1.42, don ? 0.72 : 0.8, don ? 0.78 : 0.68])]
  const spalle = [-1, 1].map((q) => pal(0.125, Tm, q * (0.36 - don * 0.04), 0.76, 0, [1, 0.9, 0.95]))
  const bac = lat(
      [
        [0, -0.2],
        [0.2, -0.19],
        [0.31, -0.08],
        [0.315, 0],
        [0.3, 0.05],
        [0, 0.06],
      ],
      Pm,
      0.68,
    ),
    cin = lat(
      [
        [0.31, 0.0],
        [0.312, 0.055],
        [0.0, 0.06],
      ],
      Cn,
      0.66,
    )
  const bust = grp(tr, ...pet, ...spalle, cin)
  const Ar = [-1, 1].map((q) => {
    const mano = grp(
      pal(0.095, Gu, 0, -0.05, 0.0, [1, 1.05, 0.8]),
      pal(0.045, Gu, -q * 0.055, -0.03, 0.06, [0.8, 1.3, 1]),
      pal(0.075, Gu, 0, -0.11, 0.02, [1.05, 0.75, 0.85]),
    )
    mano.position.y = -0.4
    const av = grp(seg(0.085, 0.062, 0.4, o.maniche ? Tm : Sk), mano)
    av.position.y = -0.4
    const g = grp(
      pal(0.108, Tm, 0, -0.03, 0),
      seg(0.108, 0.092, 0.26, Tm),
      (() => {
        const k = seg(0.092, 0.082, 0.2, o.maniche ? Tm : Sk)
        k.position.y = -0.3
        return k
      })(),
      pal(0.085, o.maniche ? Tm : Sk, 0, -0.4, 0),
      av,
    )
    g.position.set(q * (0.41 - don * 0.04), 0.76, 0)
    g.av = av
    g.q = q
    return g
  })
  bust.add(...Ar)
  const Ga = [-1, 1].map((q) => {
    const pie = grp(pal(0.12, Sh, 0, -0.02, 0.09, [0.85, 0.6, 1.65]), pal(0.09, Sh, 0, 0.02, -0.02, [0.95, 0.9, 1]))
    pie.position.y = -0.5
    const st = grp(seg(0.115, 0.085, 0.5, Pm), pie)
    st.position.y = -0.5
    const g = grp(pal(0.155, Pm, 0, -0.02, 0), seg(0.16, 0.12, 0.5, Pm), pal(0.12, Pm, 0, -0.5, 0), st)
    g.position.set(q * 0.16, -0.1, 0)
    g.st = st
    return g
  })
  const te = testa(s)
  const k = o.testa || 0.56
  te.scale.setScalar(k)
  te.position.set(0, 0.98 - te.userData.bot * k * 0.92, 0.09)
  bust.add(te)
  const tutto = grp(bac, ...Ga, bust)
  tutto.position.y = 1.22
  const g = grp(tutto)
  Object.assign(g, { bust, te, Ar, Ga, tutto })
  // guardia da picchiaduro; k = tempo in giri, verso = lato avanti
  g.guardia = (t, v = 1) => {
    const b = Math.sin(t * 2 * PI),
      b2 = Math.cos(t * 2 * PI)
    tutto.position.y = 1.15 + b * 0.022
    tutto.rotation.y = -0.35 * v
    bust.rotation.set(0.1 + b * 0.02, 0.1 * v, 0)
    te.rotation.set(-0.06 - b * 0.02, 0.25 * v + (o.sguardo || 0), 0)
    Ar.forEach((a, i) => {
      const av = (i == 0) == v > 0
      a.rotation.set(av ? -1.0 : -0.55, 0, a.q * (av ? 0.28 : 0.35) + b2 * 0.03)
      a.rotation.order = 'ZXY'
      a.av.rotation.set(av ? -1.35 + b * 0.07 : -2.0 + b * 0.06, 0, -a.q * 0.25)
    })
    Ga.forEach((l, i) => {
      const av = (i == 0) == v > 0
      l.rotation.set(av ? -0.5 : 0.28, 0, l.position.x > 0 ? 0.12 : -0.12)
      l.st.rotation.x = av ? 0.55 - b * 0.03 : 0.42 + b * 0.03
    })
  }
  g.guardia(0)
  return g
}

const luci = () => {
  G.L.value.set(-0.5, 0.6, 0.75).normalize()
  G.lc.value.set(0.7, 0.67, 0.72)
  G.amb.value.set(0.42, 0.4, 0.48)
  G.und.value.set(0.1, 0.05, 0.12)
  G.fogc.value.set(0.05, 0.02, 0.1)
  G.fog.value.set(20, 60)
  G.flash.value = 0
}
const libera = (st) => {
  st.r.dispose()
  st.r.forceContextLoss()
}
/** Mezzo busto su sfondo colorato, 256x256. */
export function ritratto(s, sfondo, scuro) {
  luci()
  const st = new Stage(64, 64, 24, 4)
  try {
    st.bg((x, w, h) => {
      const g = x.createRadialGradient(w / 2, h * 0.4, 4, w / 2, h * 0.5, w * 0.75)
      g.addColorStop(0, sfondo)
      g.addColorStop(1, scuro)
      x.fillStyle = g
      x.fillRect(0, 0, w, h)
    })
    const h = corpo(s, { testa: 0.8 })
    h.te.rotation.y = s.yaw > 0 ? -0.28 : 0.28
    st.s.add(h)
    st.cam.position.set(0, 2.62, 3.4)
    st.cam.lookAt(0, 2.6, 0)
    st.render()
    return st.out
  } finally {
    libera(st)
  }
}
/** Figura intera in guardia, senza sfondo: striscia di 16 fotogrammi 256x256 su 4 colonne. */
export function guardia(s, maglia) {
  luci()
  const st = new Stage(128, 128, 28, 2, true)
  try {
    st.r.setClearColor(0, 0)
    const c = corpo(s, { testa: 0.66, maglia, guanti: maglia })
    c.rotation.y = 0.35
    st.s.add(c)
    st.cam.position.set(0, 1.75, 7.4)
    st.cam.lookAt(0, 1.62, 0)
    const t = cv(1024, 1024),
      x = t.getContext('2d')
    for (let i = 0; i < 16; i++) {
      c.guardia(i / 16, 1)
      st.render()
      x.drawImage(st.out, (i % 4) * 256, (i >> 2) * 256)
    }
    return t
  } finally {
    libera(st)
  }
}
