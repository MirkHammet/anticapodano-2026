import { useEffect, useState } from 'react'
import { chiama } from '../../comune/diretta'
import { adesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { Cromo, Riquadro } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import sipario from '../../comune/ps1/scene/sipario.webp'
import { effetto } from '../../comune/suono'
import { MACCHINA_MS, Macchina } from './Macchina'
import { Palla } from './Palla'
import { useModello } from './modelli'
import { Pezzo } from './Pezzo'
import { chiaveImmagine, useGadget, useImmagini, type Pallina } from './motore'
import './gadget.css'

/** Se la TV è impegnata in un gioco aspetta, ma non all'infinito. */
const VECCHIA_MS = 15 * 60_000
/** Prima la macchina, poi il gacha chiuso che trema: cosa esce, e se è foil, si scopre aprendolo. */
const ATTESA_MS = MACCHINA_MS + 2_500
const DURATA_MS = ATTESA_MS + 8_000
const DURATA_FOIL_MS = ATTESA_MS + 11_000

const VISTE = 'tv-gacha-visti'
const giaViste = (): number[] => { try { return JSON.parse(sessionStorage.getItem(VISTE) ?? '[]') } catch { return [] } }

/** Il pezzo dell'asta è già aperto: la macchina lo dà alla consegna. */
const momento = (p: Pallina) => (p.gioco === 'asta' ? p.consegnata_il! : p.aperta_il!)

/** In TV, a tutto schermo, quando qualcuno apre un gacha. Con `ferma` aspetta: mai sopra una domanda, un lotto o un voto. */
export function GachaUscito({ ferma, inScena }: { ferma: boolean; inScena?: (v: boolean) => void }) {
  const g = useGadget()
  const { nome } = usePersone()
  const [mostrate, setMostrate] = useState(giaViste)
  const [fase, setFase] = useState<{ id: number; passo: 'gacha' | 'pezzo' } | null>(null)
  const prossima = ferma ? undefined : g?.consegnate
    .filter((p) => p.aperta_il && p.gioco !== 'antinatale' && !mostrate.includes(p.id) && adesso() - Date.parse(momento(p)) < VECCHIA_MS)
    .sort((a, b) => Date.parse(momento(a)) - Date.parse(momento(b)))[0]
  const id = prossima?.id
  // La tombola aspetta: un avviso alla volta.
  useEffect(() => { inScena?.(id !== undefined) }, [id, inScena])
  const foil = !!prossima?.oro
  const immagini = useImmagini()
  // Il modello 3D si scarica mentre la macchina gira.
  useModello(prossima?.gadget_id)
  useEffect(() => {
    if (!id) return
    const tempi = [
      ...[300, 800, 1_300, 1_800].map((ms) => window.setTimeout(() => effetto('manovella'), ms)),
      window.setTimeout(() => { setFase({ id, passo: 'gacha' }); effetto('pallina') }, MACCHINA_MS),
      window.setTimeout(() => { setFase({ id, passo: 'pezzo' }); effetto(foil ? 'foil' : 'pezzo'); chiama('pallina_vista', { pallina: id }) }, ATTESA_MS),
      window.setTimeout(() => setMostrate((v) => {
        const nuove = [...v, id]
        try { sessionStorage.setItem(VISTE, JSON.stringify(nuove)) } catch { /* si rivedrà dopo una ricarica */ }
        return nuove
      }), foil ? DURATA_FOIL_MS : DURATA_MS),
    ]
    return () => { tempi.forEach(clearTimeout); setFase(null) }
  }, [id, foil])
  if (!prossima) return null
  const passo = fase?.id === id ? fase!.passo : 'macchina'
  const fuori = passo === 'pezzo'
  const oro = fuori && foil
  const colore = g!.colore(prossima.gadget_id)
  const immagine = immagini[chiaveImmagine(prossima.gadget_id, oro)] ?? immagini[chiaveImmagine(prossima.gadget_id, foil)]
  const chi = nome(prossima.profilo_id)
  const fa = prossima.gioco === 'asta' ? 'ritira il suo acquisto' : 'apre il gacha'
  return (
    <SchermoPs1 sopra fondale={sipario} className="ga-tv">
      <aside className={`ga-striscia ${passo} ${oro ? 'ga-oro' : ''}`} key={prossima.id}>
        <div className="ga-posto"><Macchina colore={colore} /></div>
        {passo !== 'macchina' && <div className="ga-mostra" key={String(fuori)}>{fuori ? <><i /><Pezzo gadget={prossima.gadget_id!} oro={oro} immagine={immagine} /></> : <Palla trema colore={colore} />}</div>}
        <Riquadro key={passo}>
          {passo === 'macchina' ? <><Cromo>{chi}</Cromo><p>{fa}...</p></> : <p>{chi} {fa}{fuori ? ':' : '...'}</p>}
          {fuori && <Cromo className="giallo">{g!.gadget.find((x) => x.id === prossima.gadget_id)?.nome}</Cromo>}
          {oro && <Cromo k="r" className="ga-foil">FOIL! FOIL! FOIL!</Cromo>}
        </Riquadro>
      </aside>
    </SchermoPs1>
  )
}
