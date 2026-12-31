import { useState } from 'react'
import { usePersone } from '../../comune/persone'
import { Cromo, Riquadro, Tacche } from '../../comune/ps1/Ps1'
import { useSessione } from '../../comune/sessione'
import { chiaveImmagine, useImmagini } from '../gadget/motore'
import { lire, migliaia } from '../squizz/motore'
import { AVVISI, CALIBRA, useAsta, useOfferta } from './motore'
import './asta.css'

export default function Ospite() {
  const [ritardo] = useState(() => 1_500 + Math.random() * 2_000)
  const a = useAsta(ritardo)
  const { nome } = usePersone()
  const { profilo } = useSessione()
  const immagini = useImmagini()
  const { invio, errore, offri } = useOfferta(a?.ricarica ?? (() => undefined))
  // La cifra libera toccata da te, per questo lotto. Finché è null segue il rilancio minimo.
  const [mia, setMia] = useState<{ lotto: number; lire: number; aMano?: boolean } | null>(null)
  const [scrivo, setScrivo] = useState(false)
  const lotto = a?.lotto
  if (!a || !profilo || !lotto) {
    return <section className="ps1 ps1-telefono asta-telefono vuota"><Cromo>Asta in lire</Cromo><p>{a ? 'Tra poco si apre il primo lotto.' : 'Attendere, prego...'}</p></section>
  }
  const mio = a.portafogli.find((p) => p.profilo_id === profilo.id)
  const tasca = mio?.lire ?? 0
  const inTesta = lotto.migliore === profilo.id
  const hoPuntato = lotto.offerte.some((o) => o.p === profilo.id)
  const aperto = lotto.stato === 'aperto'
  const fuori = a.stato.un_lotto_a_testa && mio?.ha_vinto && lotto.stato !== 'venduto'
  const posso = aperto && a.avviso !== 'aggiudicato' && !inTesta && !fuori && !invio
  const scelta = mia?.lotto === lotto.id ? mia : null
  // Scritta a mano resta com'è; alzata coi tasti, se ti superano riparte dal nuovo minimo.
  const libera = !scelta ? a.minimo : scelta.aMano ? scelta.lire : Math.max(scelta.lire, a.minimo)
  const rilancia = (quanto: number) => { offri(lotto.id, quanto); setMia(null) }
  const superato = !inTesta && hoPuntato && aperto
  const mostraTasti = !fuori && !inTesta && (aperto || lotto.stato === 'sospeso')
  const pezzo = immagini[chiaveImmagine(lotto.gadget_id, lotto.oro)] ?? immagini[chiaveImmagine(lotto.gadget_id, false)]
  const tempo = lotto.offerta ? a.stato.rilancio_s : a.stato.prima_s
  const tinta = a.secondi <= 2 ? 'r' : a.secondi <= 4 ? 'g' : 'i'
  return (
    <section className="ps1 ps1-telefono asta-telefono">
      <div className="asta-vetrina">
        {pezzo && <img src={pezzo} alt="" />}
        <p>{a.premio}</p>
        <div>
          <span>{!lotto.migliore ? 'Si parte da' : lotto.stato === 'venduto' ? `Va a ${inTesta ? 'te' : nome(lotto.migliore)}` : inTesta ? 'Tu' : nome(lotto.migliore)}</span>
          <Cromo>{migliaia(lotto.offerta ?? a.stato.base)}</Cromo>
        </div>
      </div>
      <p className={`asta-stato ${inTesta ? 'bene' : superato ? 'male' : ''}`}>
        {lotto.stato === 'venduto' ? (inTesta ? 'È tuo!' : 'Lotto venduto') : lotto.stato === 'invenduto' ? 'Nessuna offerta, torna in palio' : lotto.stato === 'sospeso' ? 'Asta in pausa'
          : fuori ? 'Hai già vinto un lotto: goditi lo spettacolo' : inTesta ? 'Sei in testa' : superato ? 'Attento, ti hanno superato!' : lotto.offerta ? 'Puoi rilanciare' : 'Fai la prima offerta'}
      </p>
      {aperto && (
        <div className="asta-timer" role="timer">
          <Tacche piene={Math.ceil((a.secondi / tempo) * 10)} tinta={tinta === 'r' ? '#ff4020' : tinta === 'g' ? '#ffb020' : '#40a0ff'} />
          <Cromo k={tinta}>{a.secondi}</Cromo>
          <Cromo k={a.avviso ? 'r' : 's'}>{a.avviso ? AVVISI[a.avviso] : 'Chi offre di più?'}</Cromo>
        </div>
      )}
      {mostraTasti && (
        <>
          <div className="asta-pronte">
            {a.pronte.map((x, i) => <button key={i} className="blu" disabled={!posso || x > tasca} onClick={() => rilancia(x)}>{migliaia(x)}</button>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (posso && libera >= a.minimo && libera <= tasca) rilancia(libera) }}>
            {/* Toccando il campo si svuota, così le cifre battute non si attaccano a quella proposta. */}
            <input inputMode="numeric" autoComplete="off" aria-label="La tua cifra in lire" placeholder={`Da ${migliaia(a.minimo)}`}
              value={(scrivo && !scelta?.aMano) || !libera ? '' : migliaia(libera)} onFocus={() => setScrivo(true)} onBlur={() => setScrivo(false)}
              onChange={(e) => {
                const cifre = e.target.value.replace(/\D/g, '').slice(0, 7)
                setMia(cifre ? { lotto: lotto.id, lire: Number(cifre), aMano: true } : null)
              }} />
            <button className="verde" disabled={!posso || libera < a.minimo || libera > tasca}>Offri</button>
          </form>
          <div className="asta-calibra">
            {CALIBRA.map((x) => <button key={x} type="button" disabled={Math.max(libera, a.minimo) + x > tasca} onClick={() => setMia({ lotto: lotto.id, lire: Math.max(libera, a.minimo) + x })}>+{migliaia(x)}</button>)}
            <button type="button" aria-label="Torna al rilancio minimo" disabled={!scelta} onClick={() => setMia(null)}>↺</button>
          </div>
        </>
      )}
      {(errore || libera > tasca) && <p className="asta-errore" role="alert">{errore ?? 'Non hai abbastanza lire'}</p>}
      {lotto.offerte.length > 0 && (
        <Riquadro className={mostraTasti ? 'corto' : ''}>
          <ol className="asta-puntate">
            {[...lotto.offerte].reverse().slice(0, 6).map((o) => <li key={o.il}><span>{o.p === profilo.id ? 'Tu' : nome(o.p)}</span><span>{migliaia(o.lire)}</span></li>)}
          </ol>
        </Riquadro>
      )}
      <p className="asta-tasca"><span>{inTesta && aperto ? 'Se vinci ti restano' : 'In tasca'}</span><b>{lire(tasca - (inTesta && aperto ? lotto.offerta ?? 0 : 0))}</b></p>
    </section>
  )
}
