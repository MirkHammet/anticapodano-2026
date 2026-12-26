import { useState } from 'react'
import { useClassifica, useSerata } from '../../comune/serata'
import { comandaSquizz, useSquizz } from './motore'

const FASI = {
  fermo: 'Pronto a partire', pronti: 'Domanda in arrivo', rispondi: 'Si risponde', conti: 'Tempo scaduto', esito: 'Risultato in TV',
  annullata: 'Domanda annullata', pausa: 'In pausa', fine: 'Anno finito',
}

/** Mirko gioca: qui solo numeri. Mai testo, tipo, opzioni, soluzione o file della domanda. */
export default function Regia() {
  const { serata } = useSerata()
  const { stato, round, fase, secondi } = useSquizz(null)
  const persone = useClassifica()
  const [errore, setErrore] = useState(false)
  const [conferma, setConferma] = useState<'annulla' | 'azzera' | null>(null)
  if (!stato) return <p>Attendere, prego...</p>

  const comanda = async (azione: string, valori?: Record<string, unknown>) => {
    setConferma(null)
    setErrore(!(await comandaSquizz(azione, valori)))
  }
  const anno = serata?.anno ?? null
  const inCorso = stato.anno === anno && round?.anno === anno ? round : null
  // Il 1989 è l'anno zero, con dieci domande in tutto.
  const totale = anno === 1989 ? Math.min(10, stato.quante) : stato.quante
  const scelta = (nome: string, chiave: 'quante' | 'tempo_s' | 'pausa_s', valori: number[], unita = '') => (
    <div className="scelte sq-tempi">
      <span>{nome}</span>
      {valori.map((v) => (
        <button key={v} className={stato[chiave] === v ? 'tasto-giallo' : ''} aria-pressed={stato[chiave] === v}
          onClick={() => comanda('tempi', { [chiave]: v })}>{v}{unita}</button>
      ))}
    </div>
  )
  return (
    <>
      <h2 className="fascia"><span>SQUIZZ {anno ?? ''}</span><span>{inCorso ? `${inCorso.posizione} di ${totale}` : ''}</span></h2>
      {errore && <p className="errore" role="alert">Comando non arrivato. Riprova.</p>}
      {!anno ? <p>Scegli prima l'anno in corso.</p> : (
        <>
          <p>
            {inCorso || stato.anno === anno ? FASI[fase] : 'Pronto a partire'}
            {inCorso && fase === 'rispondi' && `: ${secondi} s, ${inCorso.risposto.length} risposte su ${persone?.length ?? '...'}`}
          </p>
          {inCorso && fase === 'rispondi' && (
            <p className="nota">Mancano: {persone?.filter((p) => !inCorso.risposto.includes(p.profilo_id)).map((p) => p.nome).join(', ') || 'nessuno'}</p>
          )}
          <div className="scelte">
            {stato.attivo && stato.anno === anno
              ? <button className="tasto-rosso" onClick={() => comanda('ferma')}>Ferma dopo questa</button>
              : <button className="tasto-verde" onClick={() => comanda('avvia', { anno, quante: stato.quante, tempo_s: stato.tempo_s, pausa_s: stato.pausa_s })}>
                  {inCorso ? 'Riprendi' : `Avvia il ${anno}`}
                </button>}
            {inCorso && stato.attivo && (fase === 'rispondi' || fase === 'esito') && <button onClick={() => comanda('avanti')}>Avanti</button>}
            {inCorso && fase === 'rispondi' && <button onClick={() => comanda('piu_tempo')}>+5 secondi</button>}
            {inCorso && inCorso.stato !== 'annullato' && <button onClick={() => setConferma('annulla')}>Annulla la domanda {inCorso.posizione}</button>}
          </div>
          {conferma && (
            <div className="riga sq-conferma">
              <span>{conferma === 'annulla' ? 'Non varrà per nessuno. Sicuro?' : `Cancello domande fatte e punti dello Squizz ${anno}. Sicuro?`}</span>
              <button className="tasto-rosso" onClick={() => comanda(conferma, { anno })}>Sì</button>
              <button onClick={() => setConferma(null)}>No</button>
            </div>
          )}
        </>
      )}
      {scelta('Domande', 'quante', [10, 15, 25])}
      {scelta('Per rispondere', 'tempo_s', [10, 12, 15, 20], ' s')}
      {scelta('Pausa', 'pausa_s', [5, 7, 10, 15], ' s')}
      <p className="nota">{stato.brani_pronti ? 'Estratti pronti sul Mac.' : 'Senza estratti: al posto dei brani partono domande di riserva.'}</p>
      {inCorso && <button className="discreto" onClick={() => setConferma('azzera')}>Rigioca il {anno} da capo</button>}
    </>
  )
}
