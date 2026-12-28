import { useEffect, useState } from 'react'
import { adesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { Cromo, Riquadro } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import macchina from '../../comune/ps1/scene/macchina.webp'
import sipario from '../../comune/ps1/scene/sipario.webp'
import { Palla } from './Palla'
import { FOIL_MS, chiaveImmagine, useGadget, useImmagini } from './motore'
import './gadget.css'

const VECCHIA_MS = 3 * 60_000
/** Prima si sa solo chi apre: cosa esce, e se è foil, arriva alla fine. */
const ATTESA_MS = 4_000
const DURATA_MS = ATTESA_MS + 7_000
const DURATA_FOIL_MS = ATTESA_MS + 14_000

/**
 * In TV quando qualcuno apre un gacha: striscia in basso, o tutto lo schermo se non c'è altro da vedere (`piena`).
 * Durante un gioco con i suoi tempi (`ferma`) tace; dopo tre minuti è storia vecchia.
 */
export function GachaUscito({ ferma, piena }: { ferma: boolean; piena: boolean }) {
  const g = useGadget()
  const { nome } = usePersone()
  const [mostrate, setMostrate] = useState<number[]>([])
  const [svelata, setSvelata] = useState<number | null>(null)
  const [foil, setFoil] = useState<number | null>(null)
  const prossima = ferma ? undefined : g?.palline
    .filter((p) => p.aperta_il && p.gioco !== 'asta' && !mostrate.includes(p.id) && adesso() - Date.parse(p.aperta_il) < VECCHIA_MS)
    .sort((a, b) => a.aperta_il!.localeCompare(b.aperta_il!))[0]
  const id = prossima?.id
  const durata = prossima?.oro ? DURATA_FOIL_MS : DURATA_MS
  const immagini = useImmagini()
  useEffect(() => {
    if (!id) return
    const apri = window.setTimeout(() => setSvelata(id), ATTESA_MS)
    const f = window.setTimeout(() => setFoil(id), ATTESA_MS + FOIL_MS)
    const t = window.setTimeout(() => setMostrate((v) => [...v, id]), durata)
    return () => { clearTimeout(apri); clearTimeout(f); clearTimeout(t) }
  }, [id, durata])
  if (!prossima) return null
  const fuori = svelata === prossima.id
  const oro = !!prossima.oro && foil === prossima.id
  const immagine = immagini[chiaveImmagine(prossima.gadget_id, oro)] ?? immagini[chiaveImmagine(prossima.gadget_id, !!prossima.oro)]
  const premio = fuori && <><Cromo className="giallo">{g!.gadget.find((x) => x.id === prossima.gadget_id)?.nome}</Cromo>{oro && <Cromo k="r" className="ga-foil">FOIL! FOIL! FOIL!</Cromo>}</>
  return (
    <SchermoPs1 sopra fondale={piena ? sipario : undefined} className={piena ? 'ga-tv' : 'ga-tv piccolo'}>
      <aside className={`ga-striscia ${oro ? 'ga-oro' : fuori && prossima.oro ? 'ga-trema' : ''}`} key={`${prossima.id}${fuori}${oro}`}>
        {piena && <img className="ga-macchina" src={macchina} alt="" />}
        <div className="ga-mostra">{fuori ? <><i />{immagine && <img src={immagine} alt="" />}</> : <Palla trema />}</div>
        <Riquadro><p>{nome(prossima.profilo_id)} apre il gacha{fuori ? ':' : '...'}</p>{premio}</Riquadro>
      </aside>
    </SchermoPs1>
  )
}
