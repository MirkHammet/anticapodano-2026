import { useEffect, useState } from 'react'
import { adesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { Palco } from '../../comune/Palco'
import { AnnoRadio, Frequenza, Radio, Ritratto } from '../../comune/radio/Radio'
import { useSerata } from '../../comune/serata'
import { effetto } from '../../comune/suono'
import { useMissioni } from './motore'
import { Esito } from './Tv'
import './missioni.css'

const CASSETTO = 'missioni-mostrate'
const VECCHIA_MS = 30 * 60_000
const DURATA_MS = 14_000

/** Tutta la TV per qualche secondo quando una missione viene svelata. Se il gioco in corso ha i suoi tempi (`ferma`), aspetta che finisca. */
export function MissioneSvelata({ ferma, inScena }: { ferma: boolean; inScena?: (v: boolean) => void }) {
  const g = useMissioni()
  const { nome } = usePersone()
  const { serata } = useSerata()
  const [mostrate, setMostrate] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(CASSETTO) ?? '[]') } catch { return [] } })
  // Al gran finale si svela tutto insieme e c'è già la sua pagina.
  const prossima = ferma || !g?.stato.attive ? undefined
    : g.missioni.find((m) => m.svelata_il && !mostrate.includes(m.id) && adesso() - Date.parse(m.svelata_il) < VECCHIA_MS && (m.stato === 'riuscita' || m.stato === 'bruciata'))
  const id = prossima?.id
  // La tombola aspetta: un avviso alla volta.
  useEffect(() => { inScena?.(id !== undefined) }, [id, inScena])
  useEffect(() => {
    if (!id) return
    effetto('missione')
    const t = window.setTimeout(() => setMostrate((v) => {
      const nuove = [...v, id]
      localStorage.setItem(CASSETTO, JSON.stringify(nuove))
      return nuove
    }), DURATA_MS)
    return () => clearTimeout(t)
  }, [id])
  if (!prossima) return null
  const sgamato = g!.accuse.find((a) => a.missione_id === prossima.id && a.stato === 'giusta')
  const chi = nome(prossima.profilo_id)
  const testimone = prossima.stato === 'riuscita' && prossima.testimone_id
  return (
    <Palco className="sopra">
      <Radio tv>
        {serata?.prova && <p className="in-prova">MODALITÀ TEST</p>}
        <header className="mi-tv-svelata">
          <Ritratto chi={prossima.profilo_id} nome={chi} />
          <div><Frequenza testo="500.04" alto={84} doppia /><div className="radio-riquadro"><h2>Missione svelata</h2><AnnoRadio /><span>{g!.missioni.filter((m) => m.svelata_il).length} finora</span></div></div>
        </header>
        <div className="radio-riquadro mi-tv-testo"><div><p className="mi-nota">{chi} doveva:</p><p className="mi-forte">{prossima.testo}</p></div><Esito m={prossima} punti={g!.stato.punti_riuscita} /></div>
        <footer className="mi-tv-piede"><span>{sgamato ? `L'ha sgamata ${nome(sgamato.da)}` : testimone ? `Confermata da ${nome(testimone)}` : ''}</span><span>Da contestare entro {g!.stato.contesta_min} minuti, dal telefono</span></footer>
      </Radio>
    </Palco>
  )
}
