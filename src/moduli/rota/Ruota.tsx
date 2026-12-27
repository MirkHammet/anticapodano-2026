import { useEffect, useRef } from 'react'
import { adesso } from '../../comune/orologio'
import { bip } from '../../tv/audio'
import { SPICCHI, etichettaSpicchio, type Giro, type StatoRota } from './motore'

const R = 500
const ANGOLO = 360 / SPICCHI.length
const COLORI: Record<string, string> = { gadget: '#e0b000', penitenza: '#b00020', piu: '#0a7a2f', meno: '#5a1080', scarica: '#0060b0', ruba: '#c05000', lire: '#007a7a' }

const punto = (gradi: number, raggio: number) => {
  const a = ((gradi - 90) * Math.PI) / 180
  return `${R + raggio * Math.cos(a)},${R + raggio * Math.sin(a)}`
}
/** Non sempre al centro dello spicchio, ma uguale su ogni schermo per lo stesso giro. */
const scarto = (id: number) => { const x = Math.sin(id * 12.9898) * 43758.5453; return (x - Math.floor(x)) * 0.7 - 0.35 }

/** La ruota si ferma esattamente a `fermo_il`: anche chi apre la pagina a metà giro la vede fermarsi con gli altri. */
export function Ruota({ stato, libera, giro }: { stato: StatoRota; libera: boolean; giro: Giro | null }) {
  const gruppo = useRef<SVGGElement>(null)
  const angolo = useRef(0)
  useEffect(() => {
    if (!giro) return
    const metti = (gradi: number) => {
      angolo.current = gradi
      gruppo.current?.setAttribute('transform', `rotate(${gradi} ${R} ${R})`)
    }
    const arrivo0 = -((giro.spicchio - 0.5 + scarto(giro.id)) * ANGOLO)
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
    <svg className="rota-ruota" viewBox={`-10 -50 ${2 * R + 20} ${2 * R + 60}`} role="img" aria-label="Sacra Rota">
      <g ref={gruppo}>
        {SPICCHI.map((e, i) => (
          <g key={i}>
            <path d={`M${R},${R} L${punto(i * ANGOLO, R)} A${R},${R} 0 0 1 ${punto((i + 1) * ANGOLO, R)} Z`}
              fill={e === 'gadget' && libera ? '#444' : COLORI[e]} stroke="#000" strokeWidth="6" />
            <text transform={`rotate(${(i + 0.5) * ANGOLO - 90} ${R} ${R}) translate(${R * 1.93} ${R})`} textAnchor="end" dominantBaseline="central" fill="#fff" fontSize="58">
              {etichettaSpicchio(e, stato, libera)}
            </text>
          </g>
        ))}
      </g>
      <circle cx={R} cy={R} r="70" fill="#000" stroke="#fff" strokeWidth="6" />
      <path d={`M${R - 40},-45 L${R + 40},-45 L${R},45 Z`} fill="#fff" stroke="#000" strokeWidth="6" />
    </svg>
  )
}
