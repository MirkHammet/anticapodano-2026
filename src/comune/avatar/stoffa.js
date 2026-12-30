// Mattoni del corpo: cilindri, palle, solidi torniti e stoffe disegnate.
import { THREE, rng, mat, tex } from './motore.js'
import { css } from './testa.js'
export const seg = (r1, r2, h, m, sx = 1, sz = 1) => {
  const g = new THREE.CylinderGeometry(r1, r2, h, 6, 1)
  const o = new THREE.Mesh(g, m)
  o.scale.set(sx, 1, sz)
  o.position.y = -h / 2
  return o
}
export const pal = (r, m, x = 0, y = 0, z = 0, s = [1, 1, 1]) => {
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
export const tornio = (pts, m, sz = 1) => {
  const g = new THREE.LatheGeometry(
    pts.map((q) => new THREE.Vector2(...q)),
    8,
  )
  const k = new THREE.Mesh(g, m)
  k.scale.z = sz
  return k
}
