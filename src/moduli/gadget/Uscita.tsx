import { useEffect, useState } from 'react'
import { adesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { useGadget } from './motore'
import './gadget.css'

const VECCHIA_MS = 3 * 60_000
const DURATA_MS = 7_000

/** Striscia in TV quando qualcuno apre una pallina. Durante un gioco con i suoi tempi (`ferma`) tace; dopo tre minuti è storia vecchia. */
export function PallinaUscita({ ferma }: { ferma: boolean }) {
  const g = useGadget()
  const { nome } = usePersone()
  const [mostrate, setMostrate] = useState<number[]>([])
  const prossima = ferma ? undefined : g?.palline
    .filter((p) => p.aperta_il && p.gioco !== 'asta' && !mostrate.includes(p.id) && adesso() - Date.parse(p.aperta_il) < VECCHIA_MS)
    .sort((a, b) => a.aperta_il!.localeCompare(b.aperta_il!))[0]
  const id = prossima?.id
  useEffect(() => {
    if (!id) return
    const t = window.setTimeout(() => setMostrate((v) => [...v, id]), DURATA_MS)
    return () => clearTimeout(t)
  }, [id])
  if (!prossima) return null
  return (
    <aside className={prossima.oro ? 'ga-striscia ga-oro' : 'ga-striscia'} key={prossima.id}>
      <span>{nome(prossima.profilo_id)} apre la pallina: </span>
      <span className="giallo">{g!.gadget.find((x) => x.id === prossima.gadget_id)?.nome}{prossima.oro && ', in ORO!'}</span>
    </aside>
  )
}
