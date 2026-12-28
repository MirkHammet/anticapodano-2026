import { useEffect, useRef } from 'react'

const SPICCHI = 9
const FASCE = 6
type P = [number, number, number]

const tinta = (esa?: string): P => {
  const n = /^#?([0-9a-f]{6})$/i.exec(esa ?? '')?.[1]
  return n ? [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)) as P : [226, 30, 60]
}

/** Gacha chiuso che gira e trema, sotto del colore della serie come nella macchina. Un foil è identico agli altri. */
export function Palla({ trema, colore }: { trema?: boolean; colore?: string }) {
  const tela = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const x = tela.current!.getContext('2d')!
    const inizio = performance.now()
    const disegna = () => {
      const t = (performance.now() - inizio) / 1000
      // Scossoni a raffiche, sempre più forti.
      const forza = trema && t % 0.9 > 0.45 ? Math.min(1, 0.3 + t / 3) : 0
      const gira = t * 0.9, storta = 0.28 + Math.sin(t * 38) * 0.16 * forza
      const [cx, cy, R] = [160 + Math.sin(t * 47) * 10 * forza, 164 - Math.abs(Math.sin(t * 19)) * 16 * forza, 118]
      const punto = (fascia: number, spicchio: number, r = 1): P => {
        const a = (fascia / FASCE) * Math.PI, b = (spicchio / SPICCHI) * 2 * Math.PI + gira
        const [px, py, pz] = [Math.sin(a) * Math.cos(b) * r, -Math.cos(a), Math.sin(a) * Math.sin(b) * r]
        const [y1, z1] = [py * 0.95 - pz * 0.3, py * 0.3 + pz * 0.95]
        return [px * Math.cos(storta) - y1 * Math.sin(storta), px * Math.sin(storta) + y1 * Math.cos(storta), z1]
      }
      const faccia = (v: P[], base: P) => {
        const m = [0, 1, 2].map((k) => v.reduce((s, p) => s + p[k], 0) / v.length)
        if (m[2] <= 0) return
        const l = Math.hypot(...m)
        const luce = 0.5 + 0.62 * Math.max(0, (m[0] * -0.45 + m[1] * -0.7 + m[2] * 0.55) / l)
        x.fillStyle = x.strokeStyle = `rgb(${base.map((c) => Math.min(255, c * luce)).join()})`
        x.beginPath()
        v.forEach((p) => x.lineTo(cx + p[0] * R, cy + p[1] * R))
        x.closePath(); x.fill(); x.stroke()
      }
      x.clearRect(0, 0, 320, 320)
      x.lineWidth = 1.2
      for (let f = 0; f < FASCE; f++) for (let s = 0; s < SPICCHI; s++) faccia([punto(f, s), punto(f, s + 1), punto(f + 1, s + 1), punto(f + 1, s)], f < FASCE / 2 ? [250, 246, 255] : tinta(colore))
      // Il bordo tra le due metà.
      for (let s = 0; s < SPICCHI * 2; s++) {
        const [a, b] = [punto(FASCE / 2, s / 2, 1.07), punto(FASCE / 2, (s + 1) / 2, 1.07)]
        faccia([[a[0], a[1] - 0.05, a[2]], [b[0], b[1] - 0.05, b[2]], [b[0], b[1] + 0.05, b[2]], [a[0], a[1] + 0.05, a[2]]], [70, 64, 92])
      }
    }
    disegna()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setInterval(disegna, 50)
    return () => clearInterval(t)
  }, [trema, colore])
  return <canvas ref={tela} className="ga-palla" width={320} height={320} aria-hidden />
}
