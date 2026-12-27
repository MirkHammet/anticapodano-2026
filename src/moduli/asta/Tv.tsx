import { useEffect } from 'react'
import { usePersone } from '../../comune/persone'
import { bip } from '../../tv/audio'
import { lire } from '../squizz/motore'
import { AVVISI, useAsta } from './motore'
import './asta.css'

export default function Tv() {
  const a = useAsta(0)
  const { nome } = usePersone()
  const avviso = a?.avviso ?? null
  useEffect(() => {
    if (avviso === 'aggiudicato') bip(330, 0.8)
    else if (avviso) bip(avviso === 'uno' ? 660 : 880, 0.25)
  }, [avviso])
  if (!a) return <p className="ciano">Attendere, prego...</p>
  const { lotto, premio } = a
  if (!lotto) return <p className="asta-vuota">ASTA<br />Tra poco si apre il primo lotto</p>
  return (
    <section className="asta-tv">
      <div className="asta-lotto">
        <h2>ASTA</h2>
        <p className="ciano">{premio?.nome}</p>
        <p className="giallo asta-cifra">{lotto.offerta ? lire(lotto.offerta) : `Si parte da ${lire(a.stato.base)}`}</p>
        {lotto.migliore && <p>{lotto.stato === 'venduto' ? 'Va a' : 'In testa'} {nome(lotto.migliore)}</p>}
        <p className={`asta-tempo ${avviso ? 'rosso' : ''}`}>
          {avviso ? AVVISI[avviso] : lotto.stato === 'aperto' ? a.secondi : lotto.stato === 'sospeso' ? 'Asta in pausa' : 'Nessuna offerta, torna in palio'}
        </p>
      </div>
      <ol className="asta-puntate">
        {[...lotto.offerte].reverse().slice(0, 10).map((o, i) => <li key={o.il} className={i ? '' : 'giallo'}><span>{nome(o.p)}</span><span>{lire(o.lire)}</span></li>)}
      </ol>
    </section>
  )
}
