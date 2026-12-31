import { useEffect, useRef, useState } from 'react'
import { useClassifica, useSerata } from '../../comune/serata'
import { chiama, useDiretta } from '../../comune/diretta'
import { supabase } from '../../comune/supabase'
import { Conferma } from '../../regia/Conferma'
import { Led, due } from '../../comune/win98/Win98'
import { Attendi, Errore, Gruppo, Luce, Scelta } from '../../regia/Pezzi'
import { Fuori, type Scorta } from './Fuori'
import { nomeAnno, nomePosizione, useSquizz, type Uscita } from './motore'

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
  const [errore, setErrore] = useState<string | null>(null)
  const [correggo, setCorreggo] = useState(false)
  // Solo numeri: di ogni domanda uscita si leggono anno, posizione e se è annullata.
  // Contare le scorte è pesante: mentre si gioca vale l'ultimo conto.
  const scorte = useRef<Scorta[] | null>(null)
  const [uscite, ricarica] = useDiretta(['squizz_round'], async () => {
    const [r, s] = await Promise.all([
      supabase.from('squizz_round').select('anno, posizione, stato').order('posizione'),
      stato?.attivo && scorte.current ? { data: scorte.current } : supabase.rpc('squizz_scorte'),
    ])
    if (s.data) scorte.current = s.data as Scorta[]
    return r.data && s.data ? { fatte: r.data as { anno: number; posizione: number; stato: string }[], scorte: s.data as Scorta[] } : null
  }, 5_000, { raccogliMs: 700, chiave: !!stato?.attivo })
  // Si parte dall'anno in gioco o da quello della serata; poi comanda chi tocca.
  const proposto = stato?.attivo ? stato.anno : serata?.anno ?? stato?.anno ?? null
  const anno = scelto ?? proposto
  useEffect(() => { if (stato?.attivo) setScelto(null) }, [stato?.attivo, stato?.anno])
  if (!stato || !uscite) return <Attendi />

  const comanda = async (azione: string, valori?: Record<string, unknown>) => {
    setErrore(await chiama('squizz_regia', { azione, valori: valori ?? {} }))
    ricarica()
  }
  const fatte = (a: number): Uscita[] => uscite.fatte.filter((u) => u.anno === a).map((u) => ({ posizione: u.posizione, annullata: u.stato === 'annullato' }))
  const diSerie = (a: number) => fatte(a).filter((u) => u.posizione <= 30).length
  // Il 1989 è l'anno zero, con dieci domande in tutto.
  const totale = (a: number) => (a === 1989 ? Math.min(10, stato.quante) : stato.quante)
  const inGioco = stato.anno !== null && round?.anno === stato.anno ? round : null
  const vivo = stato.attivo || (inGioco && ['pronti', 'rispondi', 'conti', 'esito'].includes(fase))
  const nomeRound = inGioco ? nomePosizione(inGioco.posizione, inGioco.anno) : ''
  const sigla = (n: number) => (anno! <= 1 || n <= 30 ? String(n) : n > 60 ? `E${n - 60}` : `B${n - 30}`)
  const mancano = inGioco && fase === 'rispondi' ? persone?.filter((p) => !inGioco.risposto.includes(p.profilo_id)).length ?? 0 : null
  const tempi = (
    <>
      <Scelta nome="Risposta" valori={[10, 12, 15, 20]} attuale={stato.tempo_s} fai={(v) => comanda('tempi', { tempo_s: v })} scrivi={(v) => `${v} s`} />
      <Scelta nome="Pausa" valori={[5, 7, 10, 15]} attuale={stato.pausa_s} fai={(v) => comanda('tempi', { pausa_s: v })} scrivi={(v) => `${v} s`} />
    </>
  )
  // A gioco fermo le correzioni hanno una pagina loro: così tutto il resto sta in uno schermo.
  const correzioni = correggo && !vivo && anno !== null
  return (
    <>
      <Errore testo={errore} />
      {correzioni ? <button onClick={() => setCorreggo(false)}>Torna allo Squizz</button> : vivo ? (
        <>
          <Gruppo titolo={`${nomeAnno(stato.anno)}${stato.categorie ? ', fuori serie' : ''}: ${nomeRound || 'si parte'}`} className="sq-comandi" spiega="Lo Squizz va avanti da solo. Avanti chiude subito questa fase. Ferma dopo questa lascia finire la domanda, poi puoi fare altro e riprendere.">
            <div className="riga">
              <Led testo={due(fase === 'rispondi' ? secondi : null)} alto={66} nome="Secondi" />
              <p className="cresce"><b>{FASI[fase]}{!stato.attivo && ', poi si ferma'}</b>
                <span>{mancano === null ? 'Tra poco si va avanti da soli' : `${inGioco!.risposto.length} risposte su ${persone?.length ?? '...'}`}</span></p>
              {fase === 'rispondi' && <button onClick={() => comanda('piu_tempo')}>+5 secondi</button>}
            </div>
            <div className="regia-due">
              {stato.attivo ? <button onClick={() => comanda('ferma')}>Ferma dopo questa</button>
                : <button className="w98-principale" onClick={() => comanda('riprendi')}>Continua</button>}
              <button className="w98-principale" disabled={fase !== 'rispondi' && fase !== 'esito'} onClick={() => comanda('avanti')}>Avanti</button>
            </div>
            {inGioco && inGioco.stato !== 'annullato' && (
              <Conferma className="pericolo" testo={`Annulla: ${nomeRound}`} domanda="Non varrà per nessuno. Sicuro?" fai={() => comanda('annulla', { anno: inGioco.anno, posizione: inGioco.posizione })} />
            )}
          </Gruppo>
          <Gruppo titolo="Chi ha risposto" spiega="Verde ha risposto, grigio ancora no. Cosa ha risposto non lo vedi nemmeno tu.">
            <ul className="regia-luci">
              {persone?.map((p) => <li key={p.profilo_id}><Luce di={inGioco?.risposto.includes(p.profilo_id) ? 'verde' : 'spenta'} /><span>{p.nome}</span></li>)}
            </ul>
          </Gruppo>
        </>
      ) : (
        <>
          <Gruppo titolo="La serie dell'anno" spiega="Le domande dell'anno, di tutte le categorie mescolate, con i punti per la classifica. TV e telefoni passano allo Squizz da soli.">
            <div className="regia-anni sq-anni" role="group" aria-label="Anno dello Squizz">
              {ANNI.map((a) => {
                const n = diSerie(a)
                return <button key={a} aria-pressed={a === anno} aria-label={`Squizz ${a}`} onClick={() => setScelto(a)}>{a}{n > 0 && <small>{n >= totale(a) ? 'fatto' : `${n}/${totale(a)}`}</small>}</button>
              })}
            </div>
            <Scelta nome="Domande" valori={[10, 15, 25]} attuale={stato.quante} fai={(v) => comanda('tempi', { quante: v })} />
            {tempi}
            {!!anno && anno > 1 && (diSerie(anno) < totale(anno)
              ? <button className="w98-principale" onClick={() => comanda('avvia', { anno })}>{diSerie(anno) ? `Riprendi il ${anno}` : `Avvia il ${anno}`}</button>
              : <p>Il {anno} è già finito: per giocarci ancora scegli le categorie qui accanto.</p>)}
            {anno !== null && fatte(anno).length > 0 && <button onClick={() => setCorreggo(true)}>Annulla domande o rigioca, {nomeAnno(anno).toLowerCase()}</button>}
            {!stato.brani_pronti && <p className="male">La TV non ha i brani, solo domande scritte: riaprila con Prova Spotify.</p>}
          </Gruppo>
          <Fuori anno={anno} scorte={uscite.scorte} brani={stato.brani_pronti} avvia={(v) => comanda('scelte', v)} />
        </>
      )}
      {vivo && <Gruppo titolo="Tempi" spiega="Valgono dalla prossima domanda.">{tempi}</Gruppo>}
      {anno !== null && (vivo ? fatte(anno).length > 0 : correzioni) && (
        <Gruppo largo={!vivo} titolo={`Domanda sbagliata? Annullala, ${nomeAnno(anno).toLowerCase()}`} spiega="Tocca il numero e i punti tornano indietro. Toccala di nuovo per rimetterla. E = fuori serie.">
          <div className={`scelte sq-errori ${vivo ? 'scorre' : ''}`}>
            {fatte(anno).map((u) => {
              const nome = nomePosizione(u.posizione, anno)
              return u.annullata
                ? <button key={u.posizione} aria-pressed aria-label={`${nome}, annullata`} onClick={() => comanda('ripristina', { anno, posizione: u.posizione })}>{sigla(u.posizione)}</button>
                : <Conferma key={u.posizione} testo={sigla(u.posizione)} domanda={`Annullo: ${nome}?`} fai={() => comanda('annulla', { anno, posizione: u.posizione })} />
            })}
          </div>
          {!vivo && <Conferma className="pericolo" testo={anno > 1 ? `Rigioca il ${anno} da capo` : `Azzera ${nomeAnno(anno).toLowerCase()}`} domanda="Cancello domande fatte e punti di questo Squizz?" fai={() => comanda('azzera', { anno })} />}
        </Gruppo>
      )}
    </>
  )
}
