import { useEffect, useState } from 'react'
import { usePersone } from '../../comune/persone'
import { comeAndata, useMissioni } from './motore'
import './missioni.css'

const CASSETTO = 'missioni-mostrate'
const VECCHIA_MS = 30 * 60_000
const DURATA_MS = 14_000

/** Riquadro in TV quando una missione viene svelata. Se il gioco in corso ha i suoi tempi (`ferma`), aspetta che finisca. */
export function MissioneSvelata({ ferma }: { ferma: boolean }) {
  const g = useMissioni()
  const { nome } = usePersone()
  const [mostrate, setMostrate] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(CASSETTO) ?? '[]') } catch { return [] } })
  // Al gran finale si svela tutto insieme e c'è già la sua pagina.
  const prossima = ferma || !g?.stato.attive ? undefined
    : g.missioni.find((m) => m.svelata_il && !mostrate.includes(m.id) && Date.now() - Date.parse(m.svelata_il) < VECCHIA_MS && (m.stato === 'riuscita' || m.stato === 'bruciata'))
  const id = prossima?.id
  useEffect(() => {
    if (!id) return
    const t = window.setTimeout(() => setMostrate((v) => {
      const nuove = [...v, id]
      localStorage.setItem(CASSETTO, JSON.stringify(nuove))
      return nuove
    }), DURATA_MS)
    return () => clearTimeout(t)
  }, [id])
  if (!prossima) return null
  const sgamato = g!.accuse.find((a) => a.missione_id === prossima.id && a.stato === 'giusta')
  return (
    <aside className="mi-riquadro">
      <p className="giallo">Missione di {nome(prossima.profilo_id)} {comeAndata(prossima)}{sgamato && ` da ${nome(sgamato.da)}`}</p>
      <p>{prossima.testo}</p>
    </aside>
  )
}
