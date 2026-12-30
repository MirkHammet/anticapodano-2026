import { useEffect, useState } from 'react'
import { usePersone } from '../../comune/persone'
import { Cromo, Riquadro, Tacche } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import colpo from '../../comune/ps1/scene/colpo.webp'
import sala from '../../comune/ps1/scene/asta.webp'
import premioScena from '../../comune/ps1/scene/premio.webp'
import { useEffetto } from '../../comune/suono'
import { Pezzo } from '../gadget/Pezzo'
import { chiaveImmagine, useImmagini } from '../gadget/motore'
import { lire, migliaia } from '../squizz/motore'
import { AVVISI, useAsta } from './motore'
import { useDiceInGioco } from '../../tv/occupata'
import './asta.css'

export default function Tv() {
  const a = useAsta(0)
  const { nome } = usePersone()
  const immagini = useImmagini()
  const avviso = a?.avviso ?? null
  const martello = useMartello(avviso)
  const finito = useDopo(a?.lotto?.stato === 'venduto' ? a.lotto.id : null, 2_200)
  const lotto = a?.lotto
  useDiceInGioco(lotto?.stato === 'aperto')
  useEffetto(a ? lotto?.stato === 'aperto' ? lotto.id : null : undefined, 'lotto')
  useEffetto(a ? lotto?.offerta ? `${lotto.id} ${lotto.offerta}` : null : undefined, 'offerta')
  useEffetto(a ? lotto && avviso ? `${lotto.id} ${lotto.offerta} ${avviso}` : null : undefined, avviso === 'aggiudicato' ? 'aggiudicato' : 'martello')
  if (!a || !lotto) {
    return (
      <SchermoPs1 fondale={sala} className="asta-tv">
        <Riquadro className="asta-bando"><Cromo>Asta in lire</Cromo><p>{a ? 'Tra poco si apre il primo lotto' : 'Attendere, prego...'}</p></Riquadro>
      </SchermoPs1>
    )
  }
  const pezzo = immagini[chiaveImmagine(lotto.gadget_id, lotto.oro)] ?? immagini[chiaveImmagine(lotto.gadget_id, false)]
  if (finito && lotto.migliore) {
    return (
      <SchermoPs1 fondale={premioScena} className="asta-tv">
        <div className="asta-pezzo vinto"><Pezzo gadget={lotto.gadget_id} oro={lotto.oro} immagine={pezzo} /></div>
        <Riquadro className="asta-preso"><p>{nome(lotto.migliore)} si porta a casa</p><Cromo come="h2" className={(a.premio ?? '').length > 22 ? 'lungo' : ''}>{a.premio}!</Cromo><p>{lire(lotto.offerta ?? 0)}</p></Riquadro>
      </SchermoPs1>
    )
  }
  const tempo = lotto.offerta ? a.stato.rilancio_s : a.stato.prima_s
  const puntate = [...lotto.offerte].reverse()
  return (
    <SchermoPs1 fondale={martello ?? sala} className="asta-tv">
      <div className="asta-pezzo"><Pezzo gadget={lotto.gadget_id} oro={lotto.oro} immagine={pezzo} /></div>
      <Riquadro className="asta-lotto"><Cromo>Asta, lotto {a.lotti.length}</Cromo><p>{a.premio}</p></Riquadro>
      <Riquadro className="asta-offerta">
        <p>{lotto.offerta ? 'Offerta più alta' : 'Si parte da'}</p>
        <Cromo>{migliaia(lotto.offerta ?? a.stato.base)}</Cromo>
        <p>{lotto.migliore ? nome(lotto.migliore) : 'lire'}</p>
        <ol className="asta-puntate">
          {puntate.slice(0, 7).map((o) => <li key={o.il}><span>{nome(o.p)}</span><span>{migliaia(o.lire)}</span></li>)}
        </ol>
      </Riquadro>
      <Riquadro className="asta-tempo">
        <div>
          <Cromo k={!avviso ? 's' : avviso === 'uno' ? 'g' : 'r'}>{avviso ? AVVISI[avviso] : lotto.stato === 'aperto' ? 'Chi offre di più?' : lotto.stato === 'sospeso' ? 'Asta in pausa' : 'Nessuna offerta'}</Cromo>
          <p>{lotto.stato === 'invenduto' ? 'Il pezzo torna in palio' : avviso === 'aggiudicato' ? `Va a ${nome(lotto.migliore!)}` : avviso ? 'Ultima occasione' : 'Si rilancia dal telefono'}</p>
        </div>
        {lotto.stato === 'aperto' && avviso !== 'aggiudicato' && (
          <div className="asta-conto">
            <Tacche piene={Math.ceil((a.secondi / tempo) * 10)} tinta={a.secondi <= 2 ? '#ff4020' : a.secondi <= 4 ? '#ffb020' : '#40a0ff'} />
            <Cromo k={a.secondi <= 2 ? 'r' : a.secondi <= 4 ? 'g' : 'i'}>{a.secondi}</Cromo>
            <p>secondi per {lotto.offerta ? 'rilanciare' : 'offrire'}</p>
          </div>
        )}
      </Riquadro>
    </SchermoPs1>
  )
}

/** Una martellata a ogni avviso: l'animazione riparte solo con un indirizzo nuovo, quindi il file si tiene in memoria. */
function useMartello(avviso: string | null) {
  const [file, setFile] = useState<Blob | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => { fetch(colpo).then((r) => r.blob()).then(setFile, () => undefined) }, [])
  useEffect(() => {
    if (!avviso || !file) return
    const url = URL.createObjectURL(file)
    setSrc(url)
    const t = window.setTimeout(() => setSrc(null), 1_300)
    return () => { clearTimeout(t); setSrc(null); URL.revokeObjectURL(url) }
  }, [avviso, file])
  return src
}

/** Vero quando `cosa` è la stessa da `ms`. */
function useDopo(cosa: number | null, ms: number) {
  const [passato, setPassato] = useState<number | null>(null)
  useEffect(() => {
    if (cosa === null) return
    const t = window.setTimeout(() => setPassato(cosa), ms)
    return () => clearTimeout(t)
  }, [cosa, ms])
  return cosa !== null && passato === cosa
}
