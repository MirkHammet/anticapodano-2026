import { useEffect, useRef } from 'react'
import { adesso } from '../../comune/orologio'
import { bip } from '../../tv/audio'
import { etichettaSpicchio, type Giro, type Serie, type Spicchio } from './motore'

const R = 500
// Colori forti e alternati, da ruota della TV: verde e azzurro si vince, rosso e viola si perde.
const colore = (s: Spicchio, serie: Serie[], libera: boolean) => s.tipo === 'gadget' ? (libera ? '#444' : serie.find((x) => x.id === s.serie)?.colore ?? '#e0b000')
  : s.tipo === 'lire' ? (s.valore! > 0 ? '#0a7a2f' : '#b00020') : s.tipo === 'punti' ? (s.valore! > 0 ? '#0060b0' : '#5a1080') : '#444'
/** Scritta nera sulle serie chiare, bianca sul resto. */
const scritta = (c: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#000' : '#fff' }

const punto = (gradi: number, raggio: number) => {
  const a = ((gradi - 90) * Math.PI) / 180
  return `${R + raggio * Math.cos(a)},${R + raggio * Math.sin(a)}`
}
/** Non sempre al centro dello spicchio, ma uguale su ogni schermo per lo stesso giro. */
const scarto = (id: number) => { const x = Math.sin(id * 12.9898) * 43758.5453; return (x - Math.floor(x)) * 0.7 - 0.35 }

/** La ruota si ferma esattamente a `fermo_il`: anche chi apre la pagina a metà giro la vede fermarsi con gli altri. */
export function Ruota({ spicchi, serie, libera, giro }: { spicchi: Spicchio[]; serie: Serie[]; libera: boolean; giro: Giro | null }) {
  const ANGOLO = 360 / spicchi.length
  const gruppo = useRef<SVGGElement>(null)
  const angolo = useRef(0)
  useEffect(() => {
    if (!giro) return
    const metti = (gradi: number) => {
      angolo.current = gradi
      gruppo.current?.setAttribute('transform', `rotate(${gradi} ${R} ${R})`)
    }
    const arrivo0 = -((spicchi.findIndex((s) => s.id === giro.spicchio) + 0.5 + scarto(giro.id)) * ANGOLO)
    const durata = Date.parse(giro.fermo_il) - 400 - adesso()
    if (durata < 500) return metti(arrivo0)
    const partenza = angolo.current
    const giri = 4 + Math.round(giro.forza * 4)
    const arrivo = arrivo0 + 360 * (Math.ceil((partenza - arrivo0) / 360) + giri)
    const inizio = performance.now()
    let spicchio = Math.floor(partenza / ANGOLO)
    let fotogramma = 0
    const passo = (ora: number) => {
      const t = Math.min(1, (ora - inizio) / durata)
      metti(partenza + (arrivo - partenza) * (1 - (1 - t) ** 4))
      const s = Math.floor(angolo.current / ANGOLO)
      if (s !== spicchio) { spicchio = s; bip(1400, 0.03) }
      if (t < 1) fotogramma = requestAnimationFrame(passo)
    }
    fotogramma = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(fotogramma)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giro?.id])

  return (
    <svg className="rota-ruota" viewBox={`-10 -50 ${2 * R + 20} ${2 * R + 60}`} role="img" aria-label="Ruota del Bucio de culo">
      <g ref={gruppo}>
        {spicchi.map((s, i) => (
          <g key={s.id}>
            <path d={`M${R},${R} L${punto(i * ANGOLO, R)} A${R},${R} 0 0 1 ${punto((i + 1) * ANGOLO, R)} Z`}
              fill={colore(s, serie, libera)} stroke="#000" strokeWidth="5" />
            <text transform={`rotate(${(i + 0.5) * ANGOLO - 90} ${R} ${R}) translate(${R * 1.93} ${R})`} textAnchor="end" dominantBaseline="central" fill={scritta(colore(s, serie, libera))} fontSize="44">
              {etichettaSpicchio(s, serie, libera)}
            </text>
          </g>
        ))}
      </g>
      <circle cx={R} cy={R} r="70" fill="#000" stroke="#fff" strokeWidth="6" />
      <path d={`M${R - 40},-45 L${R + 40},-45 L${R},45 Z`} fill="#fff" stroke="#000" strokeWidth="6" />
    </svg>
  )
}
