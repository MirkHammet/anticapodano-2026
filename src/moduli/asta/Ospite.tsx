import { useState } from 'react'
import { usePersone } from '../../comune/persone'
import { useSessione } from '../../comune/sessione'
import { lire, migliaia } from '../squizz/motore'
import { AVVISI, useAsta, useOfferta } from './motore'
import './asta.css'

export default function Ospite() {
  const [ritardo] = useState(() => 1_500 + Math.random() * 2_000)
  const a = useAsta(ritardo)
  const { nome } = usePersone()
  const { profilo } = useSessione()
  const { invio, errore, offri } = useOfferta(a?.ricarica ?? (() => undefined))
  const [cifra, setCifra] = useState('')
  if (!a || !profilo) return <p className="ciano">Attendere, prego...</p>
  const { lotto, premio } = a
  const mio = a.portafogli.find((p) => p.profilo_id === profilo.id)
  const inTesta = lotto?.migliore === profilo.id
  const hoPuntato = lotto?.offerte.some((o) => o.p === profilo.id)
  const fuori = a.stato.un_lotto_a_testa && mio?.ha_vinto && lotto?.stato !== 'venduto'
  const posso = lotto?.stato === 'aperto' && a.avviso !== 'aggiudicato' && !inTesta && !fuori && !invio
  const libera = Number(cifra)
  return (
    <section className="asta-telefono">
      <h2 className="fascia"><span>ASTA</span><span>{mio ? lire(mio.lire) : ''}</span></h2>
      {!lotto ? <p>Tra poco si apre il primo lotto.</p> : (
        <>
          <p className="ciano">{premio?.nome}</p>
          <p className="asta-cifra giallo">{lotto.offerta ? lire(lotto.offerta) : `Base ${lire(a.stato.base)}`}</p>
          {lotto.migliore && <p>{lotto.stato === 'venduto' ? 'Va a' : 'In testa'} {inTesta ? <b className="verde">te</b> : nome(lotto.migliore)}{!inTesta && hoPuntato && lotto.stato === 'aperto' && <span className="rosso"> · ti hanno superato</span>}</p>}
          <p className={`asta-tempo ${a.avviso ? 'rosso' : ''}`} role="timer">
            {a.avviso && a.avviso !== 'aggiudicato' ? `${AVVISI[a.avviso]} ${a.secondi}` : a.avviso ? AVVISI[a.avviso]
              : lotto.stato === 'aperto' ? `${a.secondi} s per ${lotto.offerta ? 'rilanciare' : 'offrire'}` : lotto.stato === 'sospeso' ? 'Asta in pausa' : 'Nessuna offerta, torna in palio'}
          </p>
          {fuori ? <p>Hai già vinto un lotto. Goditi lo spettacolo.</p> : (
            <>
              <div className="asta-pronte">
                {a.pronte.map((x) => <button key={x} className="tasto-verde" disabled={!posso || x > (mio?.lire ?? 0)} onClick={() => offri(lotto.id, x)}>{migliaia(x)}</button>)}
              </div>
              <form className="riga" onSubmit={(e) => { e.preventDefault(); if (posso && libera) { offri(lotto.id, libera); setCifra('') } }}>
                <input inputMode="numeric" autoComplete="off" aria-label="La tua cifra in lire" placeholder={`Da ${migliaia(a.minimo)}`}
                  value={libera ? migliaia(libera) : ''} onChange={(e) => setCifra(e.target.value.replace(/\D/g, '').slice(0, 7))} />
                <button className="tasto-verde" disabled={!posso || libera < a.minimo || libera > (mio?.lire ?? 0)}>Offri</button>
              </form>
              {libera > (mio?.lire ?? 0) && <p className="rosso">Non hai abbastanza lire</p>}
            </>
          )}
          {errore && <p className="errore" role="alert">{errore}</p>}
          <ol className="asta-puntate">
            {[...lotto.offerte].reverse().slice(0, 6).map((o) => <li key={o.il}><span>{nome(o.p)}</span><span>{lire(o.lire)}</span></li>)}
          </ol>
        </>
      )}
    </section>
  )
}
