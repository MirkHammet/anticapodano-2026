import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSessione } from '../../comune/sessione'
import { useClassifica } from '../../comune/serata'
import { Avviso, Blocchi, Finestra, Icona } from '../../comune/win98/Win98'
import { aParole, lire, migliaia, senzaPunti, soluzione, useImmagine, useRisposta, useSquizz, type Round } from './motore'
import { Cruscotto, LETTERE, Lettore, iconaRound, nomeSquizz, secondiPrecisi, testoRound, titoloRound } from './Pezzi'
import './squizz.css'

/** Il server accetta fino a mille miliardi di lire. */
const CIFRE_MAX = 12
/** Le domande lunghe si scrivono più piccole, così le risposte restano sempre a schermo. */
const taglia = (t: string) => (t.length > 72 ? 'lunga' : t.length > 40 ? 'media' : '')

export default function Ospite() {
  // Ogni telefono aspetta un tempo un po' diverso, così non spingono tutti insieme.
  const [ritardo] = useState(() => 2_500 + Math.random() * 2_000)
  const { stato, round, fase, secondi, resta } = useSquizz(ritardo)
  const { mia, rispondi } = useRisposta(round)
  const { profilo } = useSessione()
  const immagine = useImmagine(round)

  const titolo = stato ? nomeSquizz(stato.anno) : 'Squizz'
  const messaggio = (icona: string, testo: string, sotto?: string) => (
    <div className="w98-mezzo"><Finestra titolo={titolo} icona="punto" avviso><Avviso icona={icona} titolo={testo}>{sotto}</Avviso></Finestra></div>
  )
  if (!stato) return messaggio('orologio', 'Attendere, prego...')
  if (!round || fase === 'fermo') return messaggio('telefono', 'Si parte!', 'Tieni il telefono in mano, la prima domanda sta per arrivare.')
  if (fase === 'pausa') return messaggio('info', 'Squizz in pausa', 'Si riparte da qui.')
  if (fase === 'fine') return messaggio('coppa', 'Finito!', 'I risultati sono in TV.')
  if (fase === 'annullata') return messaggio('no', 'Domanda annullata', 'Non vale per nessuno.')

  const esito = round.esiti?.find((e) => e.p === profilo?.id)
  const bravi = (round.esiti ?? []).filter((e) => e.ok).sort((a, b) => a.ms - b.ms)
  const aperta = fase === 'rispondi' && !mia
  const chiusa = fase === 'esito'
  const prezzo = round.tipo === 'prezzo'
  const prezzoAperto = prezzo && !chiusa && !mia
  const piede = mia ? (mia.esito === 'arrivata' ? `Risposta registrata${mia.valore !== undefined ? `: ${lire(mia.valore)}` : ''}` : mia.esito === 'tardi' ? 'Arrivata tardi, la rete ha fatto cilecca.' : 'Invio in corso...')
    : fase === 'conti' ? 'Tempo scaduto' : fase === 'pronti' ? 'Leggi bene, si parte tra un attimo' : prezzo ? 'Scrivi quanto costava, in lire' : 'Tocca la risposta: vale la prima'
  const oggetto = (
    <div className="sq-cosa">
      <div className="w98-incavo sq-oggetto-riquadro">{immagine ? <img className="sq-oggetto" src={immagine} alt="" /> : <span className="sq-oggetto sq-mistero" aria-hidden>?</span>}</div>
      <div><p className="sq-blu-piccolo">Quanto costava?</p><p><b>{round.testo}</b></p></div>
    </div>
  )
  return (
    <Finestra className="sq-telefono" avviso icona={iconaRound(round)}
      titolo={<><span>{titoloRound(round)} - </span><span>{round.posizione > 30 && round.anno > 1 ? `extra ${round.posizione - (round.posizione > 60 ? 60 : 30)}` : round.posizione}</span></>}
      stato={[chiusa ? 'Guarda la TV, poi si riparte' : <span key="p" className="sq-piede" role="status">{piede}</span>]}>
      {!chiusa && <div className={prezzoAperto ? 'sq-prezzo-aperto' : ''}><Cruscotto risposte={round.risposto.length} secondi={fase === 'pronti' ? stato.tempo_s : secondi} fase={fase} alto={40} /></div>}
      {!chiusa && <Blocchi className="sq-tempo" resta={fase === 'pronti' ? 1 : resta} quanti={20} poco={fase === 'rispondi' && secondi <= 5} />}
      {chiusa && (
        <div className="w98-incavo sq-risultato sq-piede" role="status">
          <Icona nome={`faccina_${esito?.ok || (esito && esito.punti > 0) ? 'cool' : 'ko'}`} lato={78} />
          <div>
            <b>{esito ? (esito.ok ? 'Giusta!' : prezzo ? (esito.punti > 0 ? 'Ci sei andato vicino' : 'Lontanuccio.') : 'Sbagliata.') : mia?.esito === 'tardi' ? 'Arrivata tardi' : 'Nessuna risposta'}</b>
            <p>{!senzaPunti(round.anno) && esito && esito.punti > 0 ? `+${esito.punti} punti nello Squizz` : senzaPunti(round.anno) || round.tipo === 'videogioco' ? 'Tanto qui si gioca senza punti' : 'Niente punti stavolta'}</p>
          </div>
        </div>
      )}
      {(round.tipo === 'brano' || round.tipo === 'cartone') && !chiusa && <Lettore round={round} />}
      {prezzo ? (chiusa ? <EsitoPrezzo round={round} mio={profilo?.id} oggetto={oggetto} />
        : mia ? <>{oggetto}{mia.valore !== undefined && <p className="w98-incavo sq-detto">{lire(mia.valore)}</p>}<p>Vediamo quanto ci sei andato vicino.</p></>
          : <Prezzo key={round.id} round={round} aperta={aperta} secondi={secondi} oggetto={oggetto} manda={(valore) => rispondi({ valore })} />)
        : (
          <>
            <p className={`sq-domanda ${chiusa ? 'lunga' : taglia(testoRound(round))}`}>{testoRound(round)}</p>
            <div className="sq-opzioni">
              {round.opzioni?.map((testo, i) => {
                const n = i + 1, giusta = chiusa && round.giusta === n, sbagliata = chiusa && mia?.scelta === n && !giusta
                const classe = [mia?.scelta === n && 'scelta', giusta && 'giusta', sbagliata && 'sbagliata', chiusa && !giusta && !sbagliata && 'spenta'].filter(Boolean).join(' ')
                return (
                  <button key={n} className={classe} aria-pressed={mia?.scelta === n} disabled={!aperta} onClick={() => rispondi({ scelta: n })}>
                    <Icona nome={giusta ? 'ok' : sbagliata ? 'errore' : `lettera_${LETTERE[i]}`} lato={giusta || sbagliata ? 32 : 40} /><span>{testo}</span>
                  </button>
                )
              })}
            </div>
            {chiusa && (
              <div className="sq-numeri">
                <p className="w98-solco"><b>{bravi.length}</b>giuste</p>
                {esito?.ok && <p className="w98-solco"><b>{bravi.findIndex((e) => e.p === esito.p) + 1}°</b>posto</p>}
                {esito && <p className="w98-solco"><b>{secondiPrecisi(esito.ms)}</b>tempo</p>}
              </div>
            )}
          </>
        )}
    </Finestra>
  )
}

function EsitoPrezzo({ round, mio, oggetto }: { round: Round; mio?: string; oggetto: ReactNode }) {
  const persone = useClassifica()
  const giusto = Number(round.soluzione)
  const scritti = (round.esiti ?? []).filter((e) => e.valore !== null).sort((a, b) => Math.abs(a.valore! - giusto) - Math.abs(b.valore! - giusto) || a.ms - b.ms)
  return (
    <>
      {oggetto}
      <p className="w98-incavo sq-detto">{soluzione(round)}</p>
      <div className="w98-elenco"><table><tbody>
        {scritti.map((e, i) => <tr key={e.p} className={e.p === mio ? 'io' : ''}><td>{i + 1}</td><td>{persone?.find((p) => p.profilo_id === e.p)?.nome ?? '...'}</td><td className="destra">{migliaia(e.valore!)}</td></tr>)}
      </tbody></table></div>
    </>
  )
}

function Prezzo({ round, aperta, secondi, oggetto, manda }: { round: Round; aperta: boolean; secondi: number; oggetto: ReactNode; manda: (n: number) => void }) {
  const [cifre, setCifre] = useState('')
  const valore = Number(cifre)
  const scritto = useRef(0)
  scritto.current = valore
  // Chi ha scritto il prezzo e si è scordato di confermare non lo perde.
  useEffect(() => {
    if (aperta && secondi <= 1 && scritto.current > 0) manda(scritto.current)
  }, [aperta, secondi, manda])
  const scrivi = (t: string) => setCifre(t.replace(/\D/g, '').replace(/^0+/, '').slice(0, CIFRE_MAX))
  const cifra = (n: number) => <button key={n} type="button" className={n === 0 ? 'doppio' : ''} onClick={() => scrivi(cifre + n)}>{n}</button>
  const zeri = (nome: string, quanti: number) => <button key={nome} type="button" className="rosso" disabled={!cifre || cifre.length + quanti > CIFRE_MAX} onClick={() => scrivi(cifre + '0'.repeat(quanti))}>{nome}</button>
  return (
    <form className="sq-prezzo" onSubmit={(e) => { e.preventDefault(); if (aperta && valore > 0) manda(valore) }}>
      {oggetto}
      <div className="sq-schermo">
        {/* inputMode none: la tastiera del telefono non si apre, bastano i tasti qui sotto. */}
        <label><span>Il tuo prezzo in lire</span>
          <input key={round.id} className={`sq-cifre ${cifre.length > 9 ? 'tante' : ''}`} inputMode="none" autoComplete="off" autoFocus placeholder="0"
            value={valore ? migliaia(valore) : ''} onChange={(e) => scrivi(e.target.value)} />
        </label>
        <p className="sq-parole">{valore >= 1000 ? `${aParole(valore)}${valore % 1e6 ? '' : ' di'} lire` : 'lire'}</p>
      </div>
      <div className="sq-tastiera">
        {[7, 8, 9].map(cifra)}{zeri('mila', 3)}
        {[4, 5, 6].map(cifra)}{zeri('milioni', 6)}
        {[1, 2, 3].map(cifra)}{zeri('miliardi', 9)}
        {cifra(0)}<button type="button" className="rosso" aria-label="Azzera" disabled={!cifre} onClick={() => setCifre('')}>C</button>
        <button type="button" className="rosso" disabled={!cifre} onClick={() => setCifre(cifre.slice(0, -1))}>Cancella</button>
      </div>
      <button className="w98-principale" disabled={!aperta || !valore}>Conferma il prezzo</button>
    </form>
  )
}
