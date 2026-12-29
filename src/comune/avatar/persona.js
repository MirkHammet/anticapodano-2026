// Personaggi: testa scolpita dalla foto (scolpito.js) su un corpo a pochi poligoni.
import { THREE, PI, G, Stage, rng, mat, tex, grp, cv } from './motore.js'
import { scheda, testa, css } from './testa.js'
export { scheda, testa }
// ---- corpo
const seg = (r1, r2, h, m, sx = 1, sz = 1) => {
  const g = new THREE.CylinderGeometry(r1, r2, h, 6, 1)
  const o = new THREE.Mesh(g, m)
  o.scale.set(sx, 1, sz)
  o.position.y = -h / 2
  return o
}
const pal = (r, m, x = 0, y = 0, z = 0, s = [1, 1, 1]) => {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), m)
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
      8,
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
/** Mezzo busto di fronte su sfondo colorato, 256x256: testa, corpo e camera guardano dritto. */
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
