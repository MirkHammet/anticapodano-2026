import { useEffect, useRef, useState } from 'react'
import { adesso } from '../../comune/orologio'
import { effetto } from '../../comune/suono'
import { dipingi } from './disegna'
import type { Giro, Serie, Spicchio } from './motore'

/** Non sempre al centro dello spicchio, ma uguale su ogni schermo per lo stesso giro. */
const scarto = (id: number) => { const x = Math.sin(id * 12.9898) * 43758.5453; return (x - Math.floor(x)) * 0.7 - 0.35 }
/** Finale lento: gli ultimi 240 gradi (16 spicchi su 24) in 5,7 secondi, sempre più piano. L'ultimo spicchio dura circa un secondo e mezzo. */
const CODA_GRADI = 240
const CODA_MS = 5_700
const LAMPADINE = Array.from({ length: 36 }, (_, i) => (i * Math.PI) / 18)

/**
 * La ruota si ferma esattamente a `fermo_il`: anche chi apre la pagina a metà giro la vede fermarsi con gli altri.
 * La freccia sta a destra, così lo spicchio che vince si legge dritto. `grande` = TV: suoni e zoom nel finale.
 */
export function Ruota({ spicchi, serie, giro, grande }: { spicchi: Spicchio[]; serie: Serie[]; giro: Giro | null; grande?: boolean }) {
  const ANGOLO = 360 / spicchi.length
  const disco = useRef<HTMLCanvasElement>(null)
  const freccia = useRef<SVGSVGElement>(null)
  const angolo = useRef(0)
  const [vicina, setVicina] = useState(false)
  const lato = grande ? 1400 : 760
  const chiave = `${spicchi.map((s) => s.id)}|${serie.map((s) => s.colore)}`
  useEffect(() => {
    let vivo = true
    const fai = () => { if (vivo && disco.current) dipingi(disco.current, spicchi, serie) }
    fai()
    // Il primo disegno può arrivare prima del carattere.
    document.fonts.load('800 90px Saira', '0£').then(fai, () => undefined)
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiave, lato])
  useEffect(() => {
    if (!giro) return
    const metti = (gradi: number) => {
      angolo.current = gradi
      if (disco.current) disco.current.style.transform = `rotate(${gradi}deg)`
    }
    const arrivo0 = 90 - (spicchi.findIndex((s) => s.id === giro.spicchio) + 0.5 + scarto(giro.id)) * ANGOLO
    const durata = Date.parse(giro.fermo_il) - 500 - adesso()
    if (durata < 500) return metti(arrivo0)
    if (grande) effetto('leva')
    const partenza = angolo.current
    const giri = 2 + Math.round(giro.forza * 1.5)
    const arrivo = arrivo0 + 360 * (Math.ceil((partenza - arrivo0) / 360) + giri)
    // Due tratti senza strappi: la scrollata cala fino alla velocità da cui parte il finale, poi si frena in modo costante.
    const tutto = arrivo - partenza
    const coda = Math.min(CODA_MS, durata * 0.62), lancio = durata - coda
    const strada = tutto - CODA_GRADI
    const v1 = (2 * CODA_GRADI) / coda, v0 = (2 * strada) / lancio - v1
    const posto = (ms: number) => ms < lancio ? v0 * ms + ((v1 - v0) * ms * ms) / (2 * lancio) : tutto - CODA_GRADI * ((durata - ms) / coda) ** 2
    const inizio = performance.now()
    let spicchio = Math.floor(partenza / ANGOLO)
    let fotogramma = 0
    const passo = (ora: number) => {
      const ms = Math.min(durata, Math.max(0, ora - inizio))
      metti(partenza + posto(ms))
      const s = Math.floor(angolo.current / ANGOLO)
      if (s !== spicchio) {
        spicchio = s
        if (grande) effetto('spicchio')
        freccia.current?.animate([{ transform: 'rotate(16deg)' }, { transform: 'none' }], 130)
      }
      if (ms > lancio) setVicina(true)
      if (ms < durata) fotogramma = requestAnimationFrame(passo)
    }
    fotogramma = requestAnimationFrame(passo)
    const via = window.setTimeout(() => setVicina(false), durata + 2_600)
    return () => { cancelAnimationFrame(fotogramma); clearTimeout(via); setVicina(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giro?.id])

  return (
    <div className={`rota-ruota ${grande && vicina ? 'vicina' : ''}`} role="img" aria-label="Ruota del Bucio de culo">
      <canvas ref={disco} width={lato} height={lato} />
      <svg className="rota-cerchio" viewBox="-100 -100 200 200" aria-hidden>
        <circle r="95" fill="none" stroke="#6a3c08" strokeWidth="10" /><circle r="95" fill="none" stroke="#d89828" strokeWidth="8" /><circle r="96.5" fill="none" stroke="#ffd870" strokeWidth="2" />
        {LAMPADINE.map((a, i) => <circle key={a} className="rota-lampada" style={{ animationDelay: `${(i % 3) * -0.2}s` }} cx={95 * Math.cos(a)} cy={95 * Math.sin(a)} r="2.6" />)}
      </svg>
      <svg ref={freccia} className="rota-freccia" viewBox="0 0 100 50" aria-hidden><path d="M2 25 74 6v38z" fill="#fff" stroke="#140818" strokeWidth="3" /><path d="M2 25 74 25v19z" fill="#b8b8d0" /><circle cx="80" cy="25" r="14" fill="#ffd23c" stroke="#140818" strokeWidth="3" /></svg>
    </div>
  )
}
