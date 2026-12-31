// Personaggi: testa scolpita dalla foto (scolpito.js) su un corpo a pochi poligoni.
import { THREE, PI, G, Stage, mat, tex, grp, cv, spigola } from './motore.js'
import { scheda, testa, css, liscio, mix } from './testa.js'
import { seg, pal, stoffa, tornio } from './stoffa.js'
import { addobba, daDonna, fantasia } from './fantasia.js'
export { scheda, testa }
// ---- corpo
export function corpo(s, opzioni = {}) {
  // Gli abiti fantasy vengono dal seme, che è della persona: sempre gli stessi.
  const donna = !!s.o?.donna
  let f = opzioni.seme == null ? null : fantasia(opzioni.seme, s.veste)
  if (f && donna) f = daDonna(f)
  const o = { donna, ...f?.abiti, ...opzioni }
  const c = o.maglia || s.veste,
    p = o.calzoni || [52, 60, 92]
  const Tm = stoffa(c, { seme: 4, f: o.disegno }),
    Pm = stoffa(p, {
      seme: 9,
      f: (x) => {
        const largo = o.banda ? 5 : 1.5
        x.fillStyle = o.banda ? css(o.banda) : css(p, 0.6)
        x.fillRect(0, 0, largo, 64)
        x.fillRect(32, 0, largo, 64)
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
        x.fillStyle = o.suola ? css(o.suola) : '#c02020'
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
  const don = o.donna ? 1 : 0,
    tr = tornio(
      [
        [0, -0.02],
        [0.3 - don * 0.02, 0],
        [0.29 - don * 0.045, 0.12],
        [0.265 - don * 0.055, 0.3],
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
  const bac = tornio(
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
    cin = tornio(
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
      pal(don && o.maniche ? 0.135 : 0.108, Tm, 0, -0.03, 0),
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
  // La testa è scolpita col viso a z 0 e la nuca indietro: portata avanti, il suo centro sta sopra le spalle.
  te.position.set(0, 1.03 - te.userData.bot * k * 0.92, 0.33 * k - 0.02)
  // Il collo parte dal centro del busto, non dalla testa: così non esce mai dalla schiena, nemmeno quando la testa si gira.
  const alto = 1.03 + 0.3 * k,
    collo = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.min(0.13, 0.19 * k), 0.155, alto - 0.84, 8, 1),
      liscio(mix(s.pelle, s.pelle.map((v, i) => v * [0.86, 0.78, 0.74][i]), 0.35)),
    )
  collo.position.set(0, (alto + 0.84) / 2, -0.015)
  bust.add(te, collo)
  const tutto = grp(bac, ...Ga, bust)
  if (don) {
    // Braccia e gambe più sottili, gonna a pieghe fin sopra il ginocchio.
    for (const a of [...Ar, ...Ga]) a.scale.set(0.86, 1, 0.86)
    const Go = stoffa(o.gonna || c, {
        seme: 14,
        f: (x) => {
          x.fillStyle = css(o.suola || c, o.suola ? 1 : 0.6)
          x.fillRect(0, 54, 64, 6)
        },
      }),
      n = 24,
      go = new THREE.PlaneGeometry(1, 1, n, 2),
      P = go.attributes.position,
      U = go.attributes.uv
    for (let i = 0; i < P.count; i++) {
      const a = U.getX(i) * 2 * PI,
        v = 1 - U.getY(i),
        r = (0.285 + 0.2 * Math.pow(v, 0.8)) * (1 + (Math.round(U.getX(i) * n) % 2 ? 0.05 : -0.05) * v)
      P.setXYZ(i, Math.sin(a) * r, 0.045 - v * 0.46, Math.cos(a) * r * 0.78)
      U.setX(i, U.getX(i) * 4)
    }
    const gonna = go.toNonIndexed()
    gonna.computeVertexNormals()
    tutto.add(new THREE.Mesh(gonna, Go))
  }
  tutto.position.y = 1.22
  const g = grp(tutto)
  Object.assign(g, { bust, te, Ar, Ga, tutto })
  if (f) addobba(g, f)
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
export { daCartella } from './volto.js'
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
/** Mezzo busto di fronte su sfondo colorato, 256x256: testa, corpo e camera guardano dritto. Il seme sceglie gli abiti. */
export function ritratto(s, sfondo, scuro, seme) {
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
    const h = corpo(s, { testa: 0.8, seme })
    h.tutto.rotation.y = 0
    h.bust.rotation.y = 0
    h.te.rotation.y = 0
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

const base64 = (vista) => {
  const b = new Uint8Array(vista.buffer)
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return btoa(s)
}
/** Quanto valgono i numeri interi del modello: gli stessi in `figura/disegna.ts`. */
const PASSI = { punto: 8192, uv: 4096 }
/**
 * Il personaggio finito come testo: undici snodi, e per ogni materiale i triangoli già pronti da disegnare.
 * Lo mostra `src/comune/figura/`, che non ha bisogno di three né dei modelli per riconoscere il volto.
 */
export function modello(s, seme) {
  const g = corpo(s, { testa: 0.66, seme })
  const snodi = [[g.tutto, -1], [g.bust, 0], [g.te, 1], [g.Ar[0], 1], [g.Ar[0].av, 3], [g.Ar[1], 1], [g.Ar[1].av, 5], [g.Ga[0], 0], [g.Ga[0].st, 7], [g.Ga[1], 0], [g.Ga[1].st, 9], [g.dietro, 1]]
  g.tutto.position.y = 1.22
  for (const [o] of snodi) o.rotation.set(0, 0, 0)
  g.updateMatrixWorld(true)
  const indice = new Map(snodi.map(([o], i) => [o, i])),
    fuori = new Map(),
    inverse = snodi.map(([o]) => new THREE.Matrix4().compose(o.getWorldPosition(new THREE.Vector3()), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)).invert())
  const v = new THREE.Vector3(),
    M = new THREE.Matrix4(),
    N = new THREE.Matrix3()
  g.traverse((o) => {
    if (!o.isMesh) return
    let su = o
    while (!indice.has(su)) su = su.parent
    const j = indice.get(su),
      geo = spigola(o.geometry),
      { position: P, normal: Q, uv: U } = geo.attributes
    M.multiplyMatrices(inverse[j], o.matrixWorld)
    N.getNormalMatrix(M)
    const gruppi = Array.isArray(o.material) ? geo.groups.map((q) => [o.material[q.materialIndex], q.start, q.count]) : [[o.material, 0, P.count]]
    for (const [m, da, quanti] of gruppi) {
      if (!fuori.has(m)) fuori.set(m, { p: [], n: [], u: [] })
      const f = fuori.get(m),
        dritta = m.uniforms.map.value.flipY
      for (let i = da; i < da + quanti; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(M)
        f.p.push(Math.round(v.x * PASSI.punto), Math.round(v.y * PASSI.punto), Math.round(v.z * PASSI.punto), j)
        v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize()
        f.n.push(Math.round(v.x * 127), Math.round(v.y * 127), Math.round(v.z * 127), 0)
        const y = U ? U.getY(i) : 0
        f.u.push(Math.round((U ? U.getX(i) : 0) * PASSI.uv), Math.round((dritta ? 1 - y : y) * PASSI.uv))
      }
    }
  })
  return JSON.stringify({
    v: 1,
    snodi: snodi.map(([o, su]) => [su, ...o.position.toArray().map((n) => +n.toFixed(4))]),
    parti: [...fuori].map(([m, f]) => {
      const u = m.uniforms,
        tela = u.map.value.image,
        piccola = tela.width <= 16 || tela.height <= 16
      return {
        em: u.em.value,
        aff: u.aff.value,
        // le tinte unite sono un colore, il resto un'immagine
        ...(piccola ? { colore: [...tela.getContext('2d').getImageData(0, 0, 1, 1).data.slice(0, 3)] } : { trama: tela.toDataURL('image/webp', 0.88) }),
        p: base64(new Int16Array(f.p)),
        n: base64(new Int8Array(f.n)),
        u: base64(new Int16Array(f.u)),
      }
    }),
  })
}
