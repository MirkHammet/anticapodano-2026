// Dettagli fantasy su abiti e accessori. Il caso parte dal seme, che è della persona: ognuno ha sempre i suoi.
// La maglia tiene il colore che ha nella foto, il resto si intona o fa contrasto.
import { THREE, PI, rng, grp } from './motore.js'
import { css, liscio } from './testa.js'
import { pal, seg, stoffa, tornio } from './stoffa.js'

const TINTE = [[150, 32, 44], [36, 88, 170], [28, 122, 84], [116, 50, 156], [196, 120, 26], [28, 136, 146], [176, 56, 112], [66, 72, 98], [104, 116, 36], [204, 86, 36]]
const SCURI = [[52, 60, 92], [66, 48, 38], [44, 46, 54], [58, 74, 58], [78, 44, 62], [92, 82, 66]]
const METALLI = [[218, 172, 62], [182, 190, 202], [190, 114, 66], [96, 98, 118]]
const GEMME = [[255, 62, 84], [66, 190, 255], [76, 240, 140], [214, 110, 255], [255, 206, 60]]
const CUOIO = [92, 58, 34]

// ---- disegni sulla maglia, 64x64, si ripetono su busto e spalle
const fila = (x, passo, f) => {
  for (let j = 0; j * passo < 64; j++) for (let i = 0; i * passo < 64; i++) f((i + (j % 2) / 2) * passo, (j + 0.5) * passo, (i + j) % 2)
  x.globalAlpha = 1
}
const tratto = (x, punti, chiudi = true) => {
  x.beginPath()
  punti.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)))
  if (chiudi) {
    x.closePath()
    x.fill()
  } else x.stroke()
}
const DISEGNI = {
  righe: (x) => { for (let y = 4; y < 64; y += 12) x.fillRect(0, y, 64, 5) },
  rombi: (x) => fila(x, 16, (X, Y) => tratto(x, [[X, Y - 7], [X + 5, Y], [X, Y + 7], [X - 5, Y]])),
  scaglie: (x) => { x.lineWidth = 1.8; fila(x, 10.67, (X, Y) => { x.beginPath(); x.arc(X, Y - 3, 5.6, 0, PI); x.stroke() }) },
  stelle: (x) => fila(x, 21.33, (X, Y) => tratto(x, Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 2.6 : 6.4, a = (i / 10) * 2 * PI; return [X + Math.sin(a) * r, Y - Math.cos(a) * r] }))),
  fulmini: (x) => fila(x, 21.33, (X, Y) => tratto(x, [[X + 2, Y - 8], [X - 5, Y + 1], [X - 1, Y + 1], [X - 3, Y + 8], [X + 5, Y - 2], [X + 1, Y - 2]])),
  rune: (x) => { x.lineWidth = 1.8; fila(x, 16, (X, Y, p) => { tratto(x, [[X, Y - 5], [X, Y + 5]], false); tratto(x, p ? [[X, Y - 5], [X + 4, Y - 2], [X, Y + 1]] : [[X - 4, Y - 4], [X, Y], [X + 4, Y - 4]], false) }) },
  spine: (x) => { for (let y = 6; y < 64; y += 13) for (let X = 0; X < 64; X += 8) tratto(x, [[X, y], [X + 8, y], [X + 4, y + 8]]) },
}

/** Cosa tocca a questa persona. */
export function fantasia(seme, veste) {
  const r = rng(seme),
    uno = (l) => l[(r() * l.length) | 0],
    lontano = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
    // la prima di tre che si distingue di più dalla maglia
    stacca = (b) => [uno(TINTE), uno(TINTE), uno(TINTE)].sort((p, q) => lontano(q, b) - lontano(p, b))[0]
  const tinta = stacca(veste),
    altra = stacca(tinta),
    metallo = uno(METALLI),
    gemma = uno(GEMME),
    disegno = DISEGNI[uno(Object.keys(DISEGNI))]
  const pezzi = {
    dietro: uno(['mantello', 'mantello', 'pipistrello', 'fata', 'spada', 'scudo', 'faretra', 'ascia']),
    spalle: uno(['borchie', 'strati', 'pelo', 'cristalli', null]),
    petto: uno(['pendente', 'pozioni', 'corazza', 'sciarpa']),
    mani: uno(['guanti', 'bracciali', 'fasce']),
    vita: uno(['borsa', 'fiasca', 'drappo']),
  }
  return {
    pezzi,
    tinta,
    altra,
    metallo,
    gemma,
    abiti: {
      disegno: (x) => {
        x.fillStyle = x.strokeStyle = css(tinta)
        x.globalAlpha = 0.85
        disegno(x)
        x.globalAlpha = 1
      },
      maniche: r() < 0.6,
      calzoni: uno(SCURI),
      banda: r() < 0.5 ? altra : null,
      scarpe: r() < 0.5 ? CUOIO : altra.map((v) => v * 0.7),
      suola: metallo,
      guanti: pezzi.mani == 'guanti' ? altra : null,
    },
  }
}

/**
 * Lo stesso costume in versione da donna. Parte da ciò che è già uscito e non tira altri numeri: così `fantasia()` resta uguale per tutti.
 * Via i pezzi che allargano le spalle o nascondono il corpo; il drappo lo sostituisce la gonna.
 */
export function daDonna(f) {
  const { pezzi, abiti } = f
  return {
    ...f,
    donna: true,
    pezzi: {
      ...pezzi,
      dietro: { scudo: 'mantello', ascia: 'fata', pipistrello: 'fata' }[pezzi.dietro] ?? pezzi.dietro,
      petto: pezzi.petto == 'corazza' ? 'pendente' : pezzi.petto,
      vita: pezzi.vita == 'drappo' ? 'fiasca' : pezzi.vita,
    },
    abiti: { ...abiti, banda: null, gonna: f.altra },
  }
}

// ---- geometrie
/** Poligono piatto con spessore, dal contorno. */
const lastra = (punti, spessore, m, z = 0) => {
  const f = new THREE.Shape(punti.map((p) => new THREE.Vector2(...p)))
  const o = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: spessore, bevelEnabled: false }), m)
  o.position.z = z - spessore / 2
  return o
}
const cono = (r, h, m, x, y, z, rx = 0, rz = 0) => {
  const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), m)
  o.position.set(x, y, z)
  o.rotation.set(rx, 0, rz)
  return o
}
const sasso = (r, m, x = 0, y = 0, z = 0, s = [1, 1.35, 0.6]) => {
  const o = new THREE.Mesh(new THREE.OctahedronGeometry(r), m)
  o.position.set(x, y, z)
  o.scale.set(...s)
  return o
}
const scatola = (w, h, d, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  o.position.set(x, y, z)
  return o
}
const metti = (o, x, y, z, rx = 0, ry = 0, rz = 0) => {
  o.position.set(x, y, z)
  o.rotation.set(rx, ry, rz)
  return o
}
/** Superficie da una griglia di punti: f(u, v) con u e v da 0 a 1. */
const telo = (nu, nv, f, m) => {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv),
    p = g.attributes.position,
    uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(uv.getX(i), 1 - uv.getY(i)))
  const h = g.toNonIndexed()
  h.computeVertexNormals()
  return new THREE.Mesh(h, m)
}
/** Raggio del busto a quell'altezza, come il solido tornito di `corpo`. */
const BUSTO = [[0, 0.3], [0.12, 0.29], [0.3, 0.265], [0.5, 0.31], [0.68, 0.375], [0.78, 0.37], [0.88, 0.24], [0.94, 0.13]]
const raggio = (y) => {
  const i = Math.max(1, BUSTO.findIndex((b) => b[0] >= y)),
    [a, b] = [BUSTO[i - 1], BUSTO[i]]
  return a[1] + ((b[1] - a[1]) * (Math.min(b[0], Math.max(a[0], y)) - a[0])) / (b[0] - a[0])
}
/** Fascia di traverso attorno al busto, dalla spalla al fianco opposto. */
const traversa = (verso, largo, m) =>
  telo(18, 1, (u, v) => {
    const a = u * 2 * PI,
      y = 0.46 + verso * Math.sin(a) * 0.33 + (0.5 - v) * largo,
      r = raggio(y) + 0.025
    return [Math.sin(a) * r, y, Math.cos(a) * (r * 0.62 + 0.012)]
  }, m)

const DIETRO = {
  mantello: (g, { mt, tinta, metallo }) => {
    const st = stoffa(tinta, { seme: 21, f: (x) => { x.fillStyle = css(metallo); x.fillRect(0, 57, 64, 4); x.fillRect(0, 0, 2.5, 64); x.fillRect(61.5, 0, 2.5, 64); tratto(x, [[32, 24], [39, 34], [32, 46], [25, 34]]) } })
    g.dietro.position.set(0, 0.87, -0.12)
    g.dietro.add(telo(8, 6, (u, v) => {
      const k = 1 - u * 2
      return [k * (0.3 + 0.2 * Math.min(1, v * 1.6)), -v * 1.32, -0.02 - 0.13 * Math.min(1, v * 5) - 0.2 * v + 0.1 * k * k * (1 - v) - Math.cos(k * 9) * 0.035 * v]
    }, st))
    g.bust.add(...[-1, 1].map((q) => pal(0.055, mt, q * 0.24, 0.87, 0.1)))
    // bavero alto, aperto davanti
    g.bust.add(telo(8, 1, (u, v) => {
      const a = PI * (0.42 + u * 1.16), r = 0.2 + 0.1 * (1 - v)
      return [Math.sin(a) * r, 0.84 + 0.17 * (1 - v), Math.cos(a) * r * 0.8]
    }, st))
  },
  pipistrello: (g, { tinta }) => {
    const m = liscio(tinta.map((v) => v * 0.8)), osso = liscio(tinta.map((v) => v * 0.45))
    for (const q of [-1, 1]) {
      const ala = grp(
        lastra([[0, 0], [0.3, 0.5], [0.95, 0.72], [0.84, 0.2], [0.62, 0.3], [0.5, -0.1], [0.34, 0.08], [0.16, -0.25]], 0.015, m),
        ...[[0.3, 0.5, 0.95, 0.72], [0.3, 0.5, 0.84, 0.2], [0.3, 0.5, 0.5, -0.1], [0, 0, 0.3, 0.5]].map(([a, b, c, d]) => {
          const o = scatola(Math.hypot(c - a, d - b), 0.035, 0.035, osso, (a + c) / 2, (b + d) / 2)
          o.rotation.z = Math.atan2(d - b, c - a)
          return o
        }),
        cono(0.035, 0.14, osso, 0.3, 0.56, 0),
      )
      ala.scale.x = q
      g.bust.add(metti(ala, q * 0.08, 0.58, -0.24, 0, q * 0.38, 0))
    }
  },
  fata: (g, { gemma, metallo }) => {
    const m = liscio(gemma.map((v) => v * 0.55 + 105), { em: 0.45 }), bordo = liscio(metallo)
    const foglia = (l, w) => [...Array(9).keys()].map((i) => { const a = (i / 9) * 2 * PI; return [l / 2 - (Math.cos(a) * l) / 2, Math.sin(a) * w * (0.75 - Math.cos(a) * 0.35)] })
    for (const q of [-1, 1]) {
      const una = (l, w, rz) => {
        const o = grp(lastra(foglia(l, w), 0.012, m), lastra(foglia(l * 0.55, w * 0.3), 0.03, bordo))
        o.rotation.z = rz
        return o
      }
      const ali = grp(una(0.92, 0.26, 0.7), una(0.66, 0.2, -0.42))
      ali.scale.x = q
      g.bust.add(metti(ali, q * 0.05, 0.6, -0.25, 0, q * 0.35, 0))
    }
  },
  spada: (g, k) => g.bust.add(metti(spada(k), 0.02, 0.6, -0.3, 0, 0, -0.62)),
  scudo: (g, k) => {
    const { mt, tinta, altra, gm } = k
    const s = grp(
      tornio([[0, 0.1], [0.2, 0.08], [0.38, 0.02], [0.4, -0.02], [0, -0.02]], stoffa(tinta, { seme: 8, f: (x) => { x.fillStyle = css(altra); for (let i = 0; i < 4; i++) x.fillRect(i * 16, 0, 8, 64) } })),
      tornio([[0.36, 0.035], [0.42, 0.04], [0.43, -0.03], [0.36, -0.03]], mt),
      pal(0.1, mt, 0, 0.09, 0, [1, 0.7, 1]),
      sasso(0.06, gm, 0, 0.17, 0, [1, 0.6, 1]),
    )
    g.bust.add(metti(s, 0, 0.5, -0.34, -PI / 2, 0, 0), metti(spada(k), 0.02, 0.62, -0.27, 0, 0, -0.62))
  },
  faretra: (g, { mt, altra }) => {
    const cu = liscio(CUOIO), asta = liscio([190, 160, 110]), penna = liscio(altra)
    const f = grp(metti(seg(0.12, 0.09, 0.66, cu), 0, 0.3, 0), metti(seg(0.13, 0.13, 0.06, mt), 0, 0.32, 0))
    for (const [x, z, h] of [[-0.05, 0.02, 0.2], [0.05, 0.03, 0.26], [0, -0.05, 0.3], [0.03, -0.02, 0.16]])
      f.add(scatola(0.018, h, 0.018, asta, x, 0.6 + h / 2, z), scatola(0.075, 0.12, 0.012, penna, x, 0.6 + h, z), scatola(0.012, 0.12, 0.075, penna, x, 0.6 + h, z))
    g.bust.add(metti(f, -0.06, 0.34, -0.3, 0, 0, -0.5), traversa(1, 0.07, cu))
  },
  ascia: (g, { mt, altra, gm }) => {
    const lama = [[0.03, -0.1], [0.12, -0.13], [0.3, -0.24], [0.36, 0], [0.3, 0.24], [0.12, 0.13], [0.03, 0.1]]
    const a = grp(
      scatola(0.055, 1.25, 0.055, liscio(CUOIO)),
      ...[-1, 1].map((q) => { const l = lastra(lama, 0.04, mt); l.scale.x = q; l.position.y = 0.46; return l }),
      scatola(0.09, 0.26, 0.09, liscio(altra), 0, 0.46),
      sasso(0.055, gm, 0, 0.46, -0.06),
      cono(0.05, 0.14, mt, 0, 0.68, 0),
    )
    g.bust.add(metti(a, 0.02, 0.5, -0.31, 0, 0, -0.55))
  },
}
const spada = ({ mt, altra, gm }) =>
  grp(
    scatola(0.12, 0.86, 0.05, liscio(altra.map((v) => v * 0.7)), 0, -0.22),
    scatola(0.13, 0.08, 0.06, mt, 0, -0.62),
    scatola(0.13, 0.06, 0.06, mt, 0, 0.18),
    scatola(0.36, 0.06, 0.08, mt, 0, 0.25),
    scatola(0.05, 0.22, 0.05, liscio(CUOIO), 0, 0.38),
    sasso(0.065, gm, 0, 0.52, 0, [1, 1, 1]),
  )
const SPALLE = {
  borchie: (s, { mt, gm }) => s.add(pal(0.17, mt, 0, 0, 0, [1.05, 0.75, 1.05]), ...[-0.55, 0, 0.55].map((a) => cono(0.045, 0.16, gm, Math.sin(a) * 0.17 + 0.03, 0.12 + Math.cos(a) * 0.045, 0, 0, -a - 0.2))),
  strati: (s, { mt, at }) => s.add(pal(0.18, at, 0.03, -0.045, 0, [1.05, 0.75, 1.05]), pal(0.155, mt, 0, 0.035, 0, [1.05, 0.7, 1.05])),
  pelo: (s, { altra }) => {
    const scuro = liscio(altra.map((v) => v * 0.45 + 50)), chiaro = liscio(altra.map((v) => v * 0.45 + 92))
    s.add(pal(0.14, scuro, 0, 0.02, 0))
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, h = 0.2 + (i / 14) * 0.8, k = Math.sqrt(1 - h * h * 0.8)
      const c = cono(0.055, 0.17, i % 2 ? chiaro : scuro, Math.sin(a) * k * 0.15, h * 0.13 - 0.03, Math.cos(a) * k * 0.15)
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(a) * k, h - 0.45, Math.cos(a) * k).normalize())
      s.add(c)
    }
  },
  cristalli: (s, { mt, gm }) => s.add(pal(0.155, mt, 0, -0.01, 0, [1.05, 0.7, 1.05]), sasso(0.075, gm, 0.02, 0.15, 0, [0.8, 2, 0.8]), metti(sasso(0.055, gm, 0, 0, 0, [0.8, 1.9, 0.8]), 0.11, 0.09, 0.05, 0, 0, -0.6), metti(sasso(0.05, gm, 0, 0, 0, [0.8, 1.9, 0.8]), -0.06, 0.11, -0.07, 0, 0, 0.4)),
}
const PETTO = {
  pendente: (g, { mt, gm }) => {
    const y = 0.6, r = 0.15
    g.bust.add(telo(16, 1, (u, v) => {
      const a = u * 2 * PI, davanti = (1 + Math.cos(a)) / 2, Y = 0.9 - davanti ** 2 * 0.26 + (0.5 - v) * 0.03
      return [Math.sin(a) * (r + 0.03), Y, Math.cos(a) * (0.1 + raggio(Y) * 0.36) + 0.05 * davanti]
    }, mt), sasso(0.1, mt, 0, y, 0.25, [1, 1.2, 0.5]), sasso(0.08, gm, 0, y, 0.275))
  },
  pozioni: (g, { mt, gemma }) => {
    g.bust.add(traversa(-1, 0.1, liscio(CUOIO)))
    ;[0.25, 0, -0.25].forEach((a, i) => {
      const y = 0.46 - Math.sin(a * 1.6) * 0.33, R = raggio(y) + 0.05
      const c = i == 1 ? gemma : GEMME[(GEMME.indexOf(gemma) + 1 + i) % GEMME.length]
      g.bust.add(metti(grp(pal(0.052, liscio(c, { em: 0.35 })), metti(seg(0.02, 0.026, 0.07, liscio([214, 226, 232])), 0, 0.065, 0), metti(seg(0.026, 0.026, 0.03, mt), 0, 0.105, 0)), Math.sin(a * 1.6) * R, y, Math.cos(a * 1.6) * R * 0.62 + 0.03))
    })
  },
  corazza: (g, { mt, metallo, at, gm }) => {
    const chiaro = liscio(metallo.map((v) => Math.min(255, v * 1.18)))
    g.bust.add(telo(8, 6, (u, v) => {
      const a = (u - 0.5) * PI * 0.92, y = 0.84 - v * 0.6, r = raggio(y) + 0.03
      return [Math.sin(a) * r, y, Math.cos(a) * (r * 0.62 + 0.045)]
    }, mt), telo(8, 1, (u, v) => {
      const a = (u - 0.5) * PI * 0.94, y = 0.3 - v * 0.07, r = raggio(y) + 0.045
      return [Math.sin(a) * r, y, Math.cos(a) * (r * 0.62 + 0.05)]
    }, at), scatola(0.03, 0.42, 0.03, chiaro, 0, 0.55, 0.285), sasso(0.085, gm, 0, 0.62, 0.3))
  },
  sciarpa: (g, { tinta, metallo }) => {
    const st = stoffa(tinta, { seme: 31, f: (x) => { x.fillStyle = css(metallo); for (let y = 4; y < 64; y += 16) x.fillRect(0, y, 64, 5) } })
    g.bust.add(telo(10, 4, (u, v) => {
      const a = u * 2 * PI, b = -v * 2 * PI, r = 0.185 + Math.cos(b) * 0.06
      return [Math.sin(a) * r, 0.92 + Math.sin(b) * 0.065 - Math.cos(a) * 0.02, Math.cos(a) * r * 0.9 + 0.01]
    }, st), telo(2, 4, (u, v) => [0.08 + (u - 0.5) * 0.14 + v * 0.05, 0.9 - v * 0.5, 0.2 + Math.sin(Math.min(1, v * 2.4) * PI * 0.5) * 0.075 - v * 0.03], st))
  },
}
const VITA = {
  borsa: (g, { mt }) => {
    const cu = liscio(CUOIO.map((v) => v * 1.25))
    g.tutto.add(metti(grp(scatola(0.17, 0.17, 0.1, cu), scatola(0.18, 0.08, 0.115, liscio(CUOIO), 0, 0.05), scatola(0.035, 0.04, 0.02, mt, 0, 0.01, 0.062)), 0.29, -0.06, 0.1, 0, 1.0, 0))
  },
  fiasca: (g, { mt, gemma }) => g.tutto.add(metti(grp(pal(0.085, liscio(gemma, { em: 0.35 }), 0, 0, 0, [1, 1, 0.75]), metti(seg(0.03, 0.04, 0.09, liscio([214, 226, 232])), 0, 0.14, 0), metti(seg(0.038, 0.038, 0.035, mt), 0, 0.165, 0)), -0.29, -0.1, 0.1, 0, 0, 0.12)),
  drappo: (g, { altra, metallo }) => {
    const st = stoffa(altra, { seme: 12, f: (x) => { x.fillStyle = css(metallo); x.fillRect(0, 56, 64, 5); tratto(x, [[32, 16], [42, 30], [32, 44], [22, 30]]) } })
    g.tutto.add(...[1, -1].map((q) => telo(3, 3, (u, v) => [q * (u - 0.5) * 0.27, 0.04 - v * 0.4, q * (0.225 + v * 0.05)], st)))
  },
}
const MANI = {
  guanti: (av, { at }) => av.add(metti(seg(0.105, 0.075, 0.13, at), 0, -0.24, 0)),
  bracciali: (av, { mt, gm }) => av.add(metti(seg(0.092, 0.08, 0.17, mt), 0, -0.17, 0), sasso(0.045, gm, 0, -0.25, 0.085)),
  fasce: (av, { at }) => av.add(...[0.14, 0.22, 0.3].map((y) => metti(seg(0.086, 0.082, 0.045, at), 0, -y, 0))),
}

/** Veste il corpo già montato. `dietro` è lo snodo del mantello, che ondeggia. */
export function addobba(g, f) {
  const k = { ...f, mt: liscio(f.metallo), gm: liscio(f.gemma, { em: 0.55 }), at: liscio(f.altra) }
  const { dietro, spalle, petto, mani, vita } = f.pezzi
  g.dietro = grp()
  g.bust.add(g.dietro)
  DIETRO[dietro](g, k)
  if (spalle)
    for (const q of [-1, 1]) {
      const s = grp()
      SPALLE[spalle](s, k)
      s.scale.set(q, 1, 1)
      if (f.donna) s.scale.multiplyScalar(0.62)
      g.bust.add(metti(s, q * (f.donna ? 0.375 : 0.4), f.donna ? 0.835 : 0.82, 0))
    }
  PETTO[petto](g, k)
  const prima = g.tutto.children.length
  VITA[vita](g, k)
  // Sopra la gonna, non dentro.
  if (f.donna) for (const o of g.tutto.children.slice(prima)) o.position.set(o.position.x * 1.22, o.position.y - 0.04, o.position.z * 1.3)
  for (const a of g.Ar) MANI[mani](a.av, k)
  // stivali col risvolto e fibbia della cintura
  for (const l of g.Ga) l.st.add(metti(seg(0.125, 0.105, 0.1, k.at), 0, -0.2, 0), metti(seg(0.105, 0.098, 0.26, liscio(f.abiti.scarpe)), 0, -0.29, 0))
  g.bust.add(scatola(0.15, 0.1, 0.04, k.mt, 0, 0.03, 0.21), sasso(0.035, k.gm, 0, 0.03, 0.24))
}
