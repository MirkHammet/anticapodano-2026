import { useEffect, useState } from 'react'
import { useClassifica, useSerata } from '../../comune/serata'
import { useDiretta } from '../../comune/diretta'
import { supabase } from '../../comune/supabase'
import { Conferma } from '../../regia/Conferma'
import { comandaSquizz, nomeAnno, nomePosizione, useSquizz, type Uscita } from './motore'

const FASI = {
  fermo: 'Pronto a partire', pronti: 'Domanda in arrivo', rispondi: 'Si risponde', conti: 'Tempo scaduto', esito: 'Risultato in TV',
  annullata: 'Domanda annullata', pausa: 'In pausa', fine: 'Finito',
}
const ANNI = Array.from({ length: 12 }, (_, i) => 1989 + i)

/** Mirko gioca: qui solo numeri. Mai testo, tipo, opzioni, soluzione o file della domanda. */
export default function Regia() {
  const { serata } = useSerata()
  const { stato, round, fase, secondi } = useSquizz(null)
  const persone = useClassifica()
  const [scelto, setScelto] = useState<number | null>(null)
  const [errore, setErrore] = useState(false)
  const [errori, setErrori] = useState(false)
  // Solo numeri: di ogni domanda uscita si leggono anno, posizione e se è annullata.
  const [uscite, ricarica] = useDiretta(['squizz_round'], async () => {
    const [r, s] = await Promise.all([
      supabase.from('squizz_round').select('anno, posizione, stato').order('posizione'),
      supabase.rpc('squizz_scorte'),
    ])
    return r.data && s.data ? { fatte: r.data as { anno: number; posizione: number; stato: string }[], scorte: s.data as { anno: number; restano: number }[] } : null
  }, 5_000)
  // Si parte dall'anno in gioco o da quello della serata; poi comanda chi tocca.
  const proposto = stato?.attivo ? stato.anno : serata?.anno ?? stato?.anno ?? null
  const anno = scelto ?? proposto
  useEffect(() => { if (stato?.attivo) setScelto(null) }, [stato?.attivo, stato?.anno])
  if (!stato || !uscite) return <p>Attendere, prego...</p>

  const comanda = async (azione: string, valori?: Record<string, unknown>) => {
    setErrore(!(await comandaSquizz(azione, valori)))
    ricarica()
  }
  const fatte = (a: number): Uscita[] => uscite.fatte.filter((u) => u.anno === a).map((u) => ({ posizione: u.posizione, annullata: u.stato === 'annullato' }))
  const diSerie = (a: number) => fatte(a).filter((u) => u.posizione <= 30).length
  // Il 1989 è l'anno zero, con dieci domande in tutto.
  const totale = (a: number) => (a === 1989 ? Math.min(10, stato.quante) : stato.quante)
  const inGioco = stato.anno !== null && round?.anno === stato.anno ? round : null
  const vivo = stato.attivo || (inGioco && ['pronti', 'rispondi', 'conti', 'esito'].includes(fase))
  const restano = (a: number | null) => (stato.brani_pronti && uscite.scorte.find((s) => s.anno === a)?.restano) || 0
  const extra = Math.min(5, restano(anno))
  const giochi = Math.min(10, restano(1))
  const nomeRound = inGioco ? nomePosizione(inGioco.posizione, inGioco.anno) : ''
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
      <h2 className="fascia"><span>SQUIZZ</span><span>{vivo ? `${nomeAnno(stato.anno)} · ${nomeRound}` : 'fermo'}</span></h2>
      {errore && <p className="errore" role="alert">Comando non arrivato. Riprova.</p>}
      {vivo ? (
        <>
          <p>
            {FASI[fase]}{!stato.attivo && ', poi si ferma'}
            {inGioco && fase === 'rispondi' && `: ${secondi} s, ${inGioco.risposto.length} risposte su ${persone?.length ?? '...'}`}
          </p>
          {inGioco && fase === 'rispondi' && (
            <p className="nota">Mancano: {persone?.filter((p) => !inGioco.risposto.includes(p.profilo_id)).map((p) => p.nome).join(', ') || 'nessuno'}</p>
          )}
          <div className="scelte">
            {stato.attivo ? <button className="tasto-rosso" onClick={() => comanda('ferma')}>Ferma dopo questa</button>
              : <button className="tasto-verde" onClick={() => comanda('riprendi')}>Continua</button>}
            {(fase === 'rispondi' || fase === 'esito') && <button onClick={() => comanda('avanti')}>Avanti</button>}
            {fase === 'rispondi' && <button onClick={() => comanda('piu_tempo')}>+5 secondi</button>}
            {inGioco && inGioco.stato !== 'annullato' && (
              <Conferma testo={`Annulla: ${nomeRound}`} domanda="Non varrà per nessuno. Sicuro?" fai={() => comanda('annulla', { anno: inGioco.anno, posizione: inGioco.posizione })} />
            )}
          </div>
        </>
      ) : (
        <>
          <p>Scegli l'anno e premi Avvia: TV e telefoni passano allo Squizz da soli.</p>
          <div className="scelte sq-anni" role="group" aria-label="Anno dello Squizz">
            {ANNI.map((a) => {
              const n = diSerie(a)
              return <button key={a} className={a === anno ? 'tasto-giallo' : ''} aria-pressed={a === anno} aria-label={`Squizz ${a}`} onClick={() => setScelto(a)}>{a}<small>{n >= totale(a) ? 'fatto' : n ? `${n} su ${totale(a)}` : ' '}</small></button>
            })}
          </div>
          <div className="scelte">
            {!!anno && anno > 1 && diSerie(anno) < totale(anno) && (
              <button className="tasto-verde sq-avvia" onClick={() => comanda('avvia', { anno })}>{diSerie(anno) ? `Riprendi il ${anno}` : `Avvia il ${anno}`}</button>
            )}
            {!!anno && anno > 1 && extra > 0 && <button onClick={() => comanda('altri_brani', { anno, quanti: extra })}>{extra === 1 ? 'Un altro brano' : `Altri ${extra} brani`} del {anno}</button>}
            <button onClick={() => comanda('misto', { quanti: 10 })}>Misto: 10 domande a caso</button>
            {giochi > 0 && <button onClick={() => comanda('videogiochi', { quanti: giochi })}>Videogiochi: {giochi} colonne sonore, senza punti</button>}
          </div>
        </>
      )}
      {scelta('Domande', 'quante', [10, 15, 25])}
      {scelta('Per rispondere', 'tempo_s', [10, 12, 15, 20], ' s')}
      {scelta('Pausa', 'pausa_s', [5, 7, 10, 15], ' s')}
      <p className="nota">{stato.brani_pronti ? 'Estratti pronti sul Mac.' : 'Senza estratti: al posto dei brani partono domande di riserva.'}</p>
      {anno !== null && fatte(anno).length > 0 && (errori ? (
        <>
          <p className="nota">Tocca il numero sbagliato di {nomeAnno(anno).toLowerCase()}. In giallo quelle già annullate: si possono rimettere.</p>
          <div className="scelte">
            {fatte(anno).map((u) => {
              const nome = nomePosizione(u.posizione, anno)
              return u.annullata
                ? <button key={u.posizione} className="tasto-giallo" aria-label={`${nome}, annullata`} onClick={() => comanda('ripristina', { anno, posizione: u.posizione })}>{u.posizione}</button>
                : <Conferma key={u.posizione} testo={u.posizione > 30 && anno > 1 ? `E${u.posizione - 30}` : String(u.posizione)} domanda={`Annullo: ${nome}?`} fai={() => comanda('annulla', { anno, posizione: u.posizione })} />
            })}
            <button className="discreto" onClick={() => setErrori(false)}>Chiudi</button>
          </div>
          <Conferma className="discreto" testo={anno > 1 ? `Rigioca il ${anno} da capo` : `Azzera ${nomeAnno(anno).toLowerCase()}`} domanda="Cancello domande fatte e punti di questo Squizz?" fai={() => comanda('azzera', { anno })} />
        </>
      ) : <button className="discreto" onClick={() => setErrori(true)}>C'era un errore in una domanda passata?</button>)}
    </>
  )
}
