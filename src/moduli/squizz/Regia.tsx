import { useEffect, useState } from 'react'
import { useClassifica, useSerata } from '../../comune/serata'
import { comandaSquizz, leggiUscite, nomePosizione, useSquizz, type Uscita } from './motore'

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
  const [conferma, setConferma] = useState<{ azione: 'annulla' | 'ripristina' | 'azzera'; posizione?: number } | null>(null)
  const [uscite, setUscite] = useState<Uscita[]>([])
  const [aperto, setAperto] = useState(false)
  const anno = serata?.anno ?? null
  useEffect(() => {
    let vivo = true
    setUscite([])
    if (anno) leggiUscite(anno).then((u) => { if (vivo && u) setUscite(u) })
    return () => { vivo = false }
  }, [anno, round?.id, round?.stato])
  if (!stato) return <p>Attendere, prego...</p>

  const comanda = async (azione: string, valori?: Record<string, unknown>) => {
    setConferma(null)
    setErrore(!(await comandaSquizz(azione, valori)))
    if (anno) leggiUscite(anno).then((u) => u && setUscite(u))
  }
  const inCorso = stato.anno === anno && round?.anno === anno ? round : null
  // Il 1989 è l'anno zero, con dieci domande in tutto.
  const totale = anno === 1989 ? Math.min(10, stato.quante) : stato.quante
  // Dieci brani di scorta per anno, dal 1990.
  const extra = anno && anno > 1989 ? 10 - uscite.filter((u) => u.posizione > 30).length : 0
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
      <h2 className="fascia"><span>SQUIZZ {anno ?? ''}</span><span>{inCorso ? inCorso.posizione > 30 ? nomePosizione(inCorso.posizione) : `${inCorso.posizione} di ${totale}` : ''}</span></h2>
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
              : <button className="tasto-verde" onClick={() => inCorso ? comanda('riprendi') : comanda('avvia', { anno, quante: stato.quante, tempo_s: stato.tempo_s, pausa_s: stato.pausa_s })}>
                  {inCorso ? 'Riprendi' : `Avvia il ${anno}`}
                </button>}
            {inCorso && stato.attivo && (fase === 'rispondi' || fase === 'esito') && <button onClick={() => comanda('avanti')}>Avanti</button>}
            {inCorso && fase === 'rispondi' && <button onClick={() => comanda('piu_tempo')}>+5 secondi</button>}
            {inCorso && inCorso.stato !== 'annullato' && <button onClick={() => setConferma({ azione: 'annulla', posizione: inCorso.posizione })}>Annulla: {nomePosizione(inCorso.posizione)}</button>}
            {!stato.attivo && stato.brani_pronti && extra > 0 && <button onClick={() => comanda('altri_brani', { anno, quanti: Math.min(5, extra) })}>Altri {Math.min(5, extra)} brani del {anno}</button>}
          </div>
          {inCorso && (aperto ? (
            <>
              <p className="nota">Tocca il numero da annullare. In giallo quelle già annullate: si possono rimettere.</p>
              <div className="scelte">
                {uscite.map((u) => (
                  <button key={u.posizione} className={u.annullata ? 'tasto-giallo' : ''} aria-label={`${nomePosizione(u.posizione)}${u.annullata ? ', annullata' : ''}`}
                    onClick={() => setConferma({ azione: u.annullata ? 'ripristina' : 'annulla', posizione: u.posizione })}>{u.posizione > 30 ? `E${u.posizione - 30}` : u.posizione}</button>
                ))}
                <button className="discreto" onClick={() => setAperto(false)}>Chiudi</button>
              </div>
            </>
          ) : <button className="discreto" onClick={() => setAperto(true)}>C'era un errore in una domanda passata?</button>)}
          {conferma && (
            <div className="riga sq-conferma">
              <span>{conferma.azione === 'annulla' ? `${nomePosizione(conferma.posizione!)}: non varrà per nessuno: i punti si tolgono. Sicuro?`
                : conferma.azione === 'ripristina' ? `${nomePosizione(conferma.posizione!)}: torna valida, con i punti di prima. Sicuro?`
                : `Cancello domande fatte e punti dello Squizz ${anno}. Sicuro?`}</span>
              <button className="tasto-rosso" onClick={() => comanda(conferma.azione, { anno, posizione: conferma.posizione })}>Sì</button>
              <button onClick={() => setConferma(null)}>No</button>
            </div>
          )}
        </>
      )}
      {scelta('Domande', 'quante', [10, 15, 25])}
      {scelta('Per rispondere', 'tempo_s', [10, 12, 15, 20], ' s')}
      {scelta('Pausa', 'pausa_s', [5, 7, 10, 15], ' s')}
      <p className="nota">{stato.brani_pronti ? 'Estratti pronti sul Mac.' : 'Senza estratti: al posto dei brani partono domande di riserva.'}</p>
      {inCorso && <button className="discreto" onClick={() => setConferma({ azione: 'azzera' })}>Rigioca il {anno} da capo</button>}
    </>
  )
}
