import { useEffect, useRef, useState } from 'react'
import { useSessione } from '../../comune/sessione'
import { aParole, lire, nomeAnno, migliaia, senzaPunti, soluzione, titoloTipo, useRisposta, useSquizz, type Round } from './motore'
import { Tempo } from './Tempo'
import './squizz.css'

/** Il server accetta fino a mille miliardi di lire. */
const CIFRE_MAX = 12
const LETTERE = ['A', 'B', 'C', 'D']

export default function Ospite() {
  // Ogni telefono aspetta un tempo un po' diverso, così non spingono tutti insieme.
  const [ritardo] = useState(() => 2_500 + Math.random() * 2_000)
  const { stato, round, fase, secondi, resta } = useSquizz(ritardo)
  const { mia, rispondi } = useRisposta(round)
  const { profilo } = useSessione()

  if (!stato) return <p className="ciano sq-messaggio">Attendere, prego...</p>
  if (!round || fase === 'fermo') return <p className="sq-messaggio">Lo Squizz sta per partire. Tieni il telefono in mano.</p>
  if (fase === 'pausa') return <p className="sq-messaggio">Squizz in pausa. Si riprende da qui.</p>
  if (fase === 'fine') return <p className="sq-messaggio">{stato.anno! > 1 ? `Il ${stato.anno} è finito` : `${nomeAnno(stato.anno)}: finito`}. I risultati sono in TV.</p>
  if (fase === 'annullata') return <p className="sq-messaggio">Domanda annullata, non vale per nessuno.</p>

  const esito = round.esiti?.find((e) => e.p === profilo?.id)
  const aperta = fase === 'rispondi' && !mia
  return (
    <section className="sq sq-telefono">
      <h2 className="fascia"><span>{titoloTipo[round.tipo]}</span><span>{round.posizione > 30 && round.anno > 1 ? `extra ${round.posizione - 30}` : round.posizione}</span></h2>
      <Tempo fase={fase} secondi={secondi} resta={resta} />
      <p className="sq-domanda">{round.tipo === 'prezzo' ? `Quanto costava? ${round.testo}` : round.testo}</p>
      {round.tipo === 'prezzo'
        ? fase !== 'esito' && !mia && <Prezzo key={round.id} round={round} aperta={aperta} secondi={secondi} manda={(valore) => rispondi({ valore })} />
        : (
          <div className="sq-opzioni">
            {round.opzioni?.map((testo, i) => {
              const n = i + 1
              const classe = [mia?.scelta === n && 'scelta', fase === 'esito' && round.giusta === n && 'giusta',
                fase === 'esito' && mia?.scelta === n && round.giusta !== n && 'sbagliata'].filter(Boolean).join(' ')
              return (
                <button key={n} className={classe} aria-pressed={mia?.scelta === n} disabled={!aperta} onClick={() => rispondi({ scelta: n })}>
                  <span>{LETTERE[i]}</span><span>{testo}</span>
                </button>
              )
            })}
          </div>
        )}
      <div className="sq-piede" role="status">
        {fase === 'esito' ? (
          <>
            {round.tipo === 'prezzo' && <p>Costava <span className="giallo">{soluzione(round)}</span></p>}
            {mia?.valore !== undefined && <p>Hai detto {lire(mia.valore)}</p>}
            {esito
              ? <p className={esito.ok ? 'verde' : 'rosso'}>{esito.ok ? 'Giusta!' : 'Sbagliata.'}{!senzaPunti(round.anno) && esito.punti > 0 && ` +${esito.punti} punti`}</p>
              : <p>{mia?.esito === 'tardi' ? 'La risposta è arrivata tardi.' : 'Nessuna risposta.'}</p>}
          </>
        ) : mia ? (
          <p>{mia.esito === 'arrivata' ? <span className="verde">Risposta registrata{mia.valore !== undefined && `: ${lire(mia.valore)}`}</span>
            : mia.esito === 'tardi' ? <span className="rosso">Arrivata tardi, la rete ha fatto cilecca.</span> : 'Invio in corso...'}</p>
        ) : fase === 'conti' ? <p>Tempo scaduto</p> : null}
      </div>
    </section>
  )
}

function Prezzo({ round, aperta, secondi, manda }: { round: Round; aperta: boolean; secondi: number; manda: (n: number) => void }) {
  const [cifre, setCifre] = useState('')
  const valore = Number(cifre)
  const scritto = useRef(0)
  scritto.current = valore
  // Chi ha scritto il prezzo e si è scordato di confermare non lo perde.
  useEffect(() => {
    if (aperta && secondi <= 1 && scritto.current > 0) manda(scritto.current)
  }, [aperta, secondi, manda])
  const scrivi = (t: string) => setCifre(t.replace(/\D/g, '').replace(/^0+/, '').slice(0, CIFRE_MAX))
  return (
    <form className="sq-prezzo" onSubmit={(e) => { e.preventDefault(); if (aperta && valore > 0) manda(valore) }}>
      <label>Il tuo prezzo in lire
        <input key={round.id} inputMode="numeric" autoComplete="off" autoFocus placeholder="0"
          value={valore ? migliaia(valore) : ''} onChange={(e) => scrivi(e.target.value)} />
      </label>
      <div className="riga">
        {([['mila', 3], ['milioni', 6], ['miliardi', 9]] as const).map(([nome, zeri]) => (
          <button key={nome} type="button" disabled={!cifre || cifre.length + zeri > CIFRE_MAX} onClick={() => scrivi(cifre + '0'.repeat(zeri))}>{nome}</button>
        ))}
      </div>
      <p className="ciano sq-parole">{valore >= 1000 ? `${aParole(valore)}${valore % 1e6 ? '' : ' di'} lire` : 'Scrivi il numero, poi tocca mila, milioni o miliardi'}</p>
      <div className="riga">
        <button type="button" disabled={!cifre} onClick={() => setCifre('')}>Cancella</button>
        <button className="tasto-verde" disabled={!aperta || !valore}>Conferma</button>
      </div>
    </form>
  )
}
