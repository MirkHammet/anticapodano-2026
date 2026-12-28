import { etichettaSpicchio, type Serie, type Spicchio } from './motore'

// Il disco della ruota, dipinto una volta sola su un canvas. Lire verdi o rosse, più scure quanto più sono grosse;
// punti gialli o viola; gacha del colore della loro serie, coi brillantini e i bordi d'oro.

type Tinta = [chiaro: string, scuro: string, scritta: string]
const LIRE: [Tinta, Tinta][] = [
  [['#2fbf5a', '#0c7a32', '#fff'], ['#ff4a44', '#c01420', '#fff']],
  [['#1c9c48', '#065a24', '#fff'], ['#dc2430', '#8a0a14', '#fff']],
  [['#0c7a3a', '#023c1a', '#ffe060'], ['#a80c18', '#4a0208', '#ffe060']],
]
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
function tinta(s: Spicchio, serie: Serie[], libera: boolean): Tinta {
  const v = s.valore ?? 0
  if (s.tipo === 'lire') return LIRE[Math.abs(v) <= 10_000 ? 0 : Math.abs(v) <= 20_000 ? 1 : 2][v > 0 ? 0 : 1]
  if (s.tipo === 'punti') return v > 0 ? ['#ffd83a', '#f0a010', '#3a1c00'] : ['#9a48d0', '#4c1480', '#fff']
  const c = s.tipo === 'gadget' && !libera ? serie.find((x) => x.id === s.serie)?.colore ?? '#e0b000' : '#555566'
  const [r, g, b] = rgb(c)
  return [c, `rgb(${r * 0.55},${g * 0.55},${b * 0.55})`, r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#20242e' : '#fff']
}

export function dipingi(canvas: HTMLCanvasElement, spicchi: Spicchio[], serie: Serie[], libera: boolean) {
  const x = canvas.getContext('2d')!
  const n = canvas.width, c = n / 2, R = c - 2, u = n / 1536, passo = (2 * Math.PI) / spicchi.length
  const da = (i: number) => -Math.PI / 2 + i * passo
  const cerchio = (px: number, py: number, r: number, colore: string | CanvasGradient) => { x.fillStyle = colore; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill() }
  x.clearRect(0, 0, n, n)
  // Sempre uguali, così la ruota non cambia da uno schermo all'altro.
  let seme = 7
  const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647
  spicchi.forEach((s, i) => {
    const [chiaro, scuro] = tinta(s, serie, libera)
    const g = x.createRadialGradient(c, c, R * 0.22, c, c, R)
    g.addColorStop(0, scuro); g.addColorStop(0.75, chiaro); g.addColorStop(1, scuro)
    x.fillStyle = g
    x.beginPath(); x.moveTo(c, c); x.arc(c, c, R, da(i), da(i + 1)); x.closePath(); x.fill()
    if (s.tipo !== 'gadget' || libera) return
    for (let k = 0; k < 110; k++) {
      const a = da(i) + caso() * passo, q = R * (0.25 + caso() * 0.75)
      cerchio(c + Math.cos(a) * q, c + Math.sin(a) * q, (1.5 + caso() * 3.4) * u, `rgba(255,255,255,${0.4 + caso() * 0.6})`)
    }
  })
  spicchi.forEach((s, i) => {
    const oro = s.tipo === 'gadget' || spicchi.at(i - 1)!.tipo === 'gadget'
    for (const [w, k] of (oro ? [[17, '#5a3400'], [10, '#ffd84a'], [4, '#fffbe0']] : [[9, '#140818'], [3, 'rgba(255,255,255,.55)']]) as [number, string][]) {
      x.strokeStyle = k; x.lineWidth = w * u
      x.beginPath(); x.moveTo(c, c); x.lineTo(c + R * Math.cos(da(i)), c + R * Math.sin(da(i))); x.stroke()
    }
  })
  x.lineJoin = 'round'
  x.textBaseline = 'middle'
  spicchi.forEach((s, i) => {
    const [, scuro, scritta] = tinta(s, serie, libera)
    const nera = scritta !== '#fff' && scritta !== '#ffe060'
    x.save()
    x.translate(c, c)
    x.rotate(da(i + 0.5))
    x.font = `italic 800 ${(s.tipo === 'gadget' ? 118 : 98) * u}px Saira`
    x.textAlign = 'right'
    x.lineWidth = 13 * u
    x.strokeStyle = nera ? 'rgba(255,255,255,.9)' : '#140818'
    x.fillStyle = scritta
    const testo = etichettaSpicchio(s, libera)
    x.strokeText(testo, R * 0.955, 4 * u, R * 0.5)
    x.fillText(testo, R * 0.955, 4 * u, R * 0.5)
    x.translate(R * 0.39, 0)
    x.strokeStyle = '#140818'
    x.lineWidth = 6 * u
    if (s.tipo === 'gadget') {
      const r = 42 * u
      x.rotate(-0.35)
      x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, r, Math.PI, 0); x.fill()
      x.fillStyle = scuro; x.beginPath(); x.arc(0, 0, r, 0, Math.PI); x.fill()
      x.beginPath(); x.arc(0, 0, r, 0, 7); x.moveTo(-r, 0); x.lineTo(r, 0); x.stroke()
    } else if (s.tipo === 'lire') {
      const w = 70 * u, h = 38 * u
      x.fillStyle = s.valore! > 0 ? '#e8ffd8' : '#ffe0d8'
      x.fillRect(-w / 2, -h / 2, w, h); x.strokeRect(-w / 2, -h / 2, w, h)
      cerchio(0, 0, 12 * u, scuro)
      if (s.valore! < 0) { x.strokeStyle = '#e01020'; x.lineWidth = 9 * u; x.beginPath(); x.moveTo(-w * 0.55, h * 0.6); x.lineTo(w * 0.55, -h * 0.6); x.stroke() }
    } else {
      const r = 40 * u
      x.beginPath()
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.45 : r; x.lineTo(q * Math.cos(a), q * Math.sin(a)) }
      x.closePath()
      x.fillStyle = (s.valore ?? -1) > 0 ? '#fff' : '#d8a0ff'
      x.stroke(); x.fill()
    }
    x.restore()
  })
  // Mozzo: raggiera da circo e moneta da una lira.
  cerchio(c, c, R * 0.3, '#160820')
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#ffd23c' : '#d01028'; x.beginPath(); x.moveTo(c, c); x.arc(c, c, R * 0.285, (i * Math.PI) / 8, ((i + 1) * Math.PI) / 8); x.fill() }
  cerchio(c, c, R * 0.2, '#160820')
  const g = x.createRadialGradient(c - R * 0.05, c - R * 0.06, 0, c, c, R * 0.18)
  g.addColorStop(0, '#fff6c0'); g.addColorStop(0.6, '#ffd23c'); g.addColorStop(1, '#c88810')
  cerchio(c, c, R * 0.175, g)
  x.fillStyle = '#d01028'
  x.font = `italic 800 ${230 * u}px Saira`
  x.textAlign = 'center'
  x.fillText('£', c - 4 * u, c + 10 * u)
}
