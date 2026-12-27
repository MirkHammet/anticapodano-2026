import { useClassifica } from '../../comune/serata'
import { lire, nomeAnno, nomePosizione, senzaPunti, soluzione, titoloTipo, useClassificaAnno, useImmagine, useMigliori, useSquizz } from './motore'
import { useAnnunciaEstratti, useEstratto } from './estratti'
import { Tempo } from './Tempo'
import './squizz.css'

const LETTERE = ['A', 'B', 'C', 'D']

export default function Tv() {
  const { stato, round, fase, secondi, resta } = useSquizz(0)
  const persone = useClassifica()
  const anno = useClassificaAnno(stato?.anno ?? null, fase === 'fine')
  const migliori = useMigliori(stato?.anno ?? null, fase === 'fine')
  const immagine = useImmagine(round)
  useAnnunciaEstratti()
  const { manca } = useEstratto(round, fase)
  const nome = (id: string) => persone?.find((p) => p.profilo_id === id)?.nome ?? '...'

  if (!stato) return <p className="ciano sq-messaggio">Attendere, prego...</p>
  // Tutti e dieci, anche chi non ha risposto a niente.
  const finale = anno && [...anno, ...(persone ?? []).filter((p) => !anno.some((r) => r.p === p.profilo_id)).map((p) => ({ p: p.profilo_id, punti: 0, giuste: 0 }))]
  if (fase === 'fine') return (
    <section className="sq">
      <h2 className="fascia"><span>SQUIZZ {nomeAnno(stato.anno)}</span><span>{senzaPunti(stato.anno) ? 'SENZA PUNTI' : 'PUNTI'}</span></h2>
      <ol className="righe sq-anno">
        {finale?.map((r, i) => <li key={r.p}><span className="verde">{i + 1}</span><span>{nome(r.p)}</span><span className="giallo">{senzaPunti(stato.anno) ? `${r.giuste} giuste` : r.punti}</span></li>)}
      </ol>
      {migliori.map((m) => <p key={m.categoria} className="sq-migliore"><span className="ciano">{m.categoria}:</span> {nome(m.p)} <span className="giallo">+{m.punti}</span></p>)}
    </section>
  )
  if (!round || fase === 'fermo') return <p className="sq-messaggio">SQUIZZ {nomeAnno(stato.anno)}<br />Telefoni in mano</p>
  if (fase === 'pausa') return <p className="sq-messaggio">SQUIZZ IN PAUSA</p>
  if (fase === 'annullata') return <p className="sq-messaggio">Domanda annullata, non vale per nessuno.</p>

  const esito = fase === 'esito'
  return (
    <section className="sq sq-tv">
      <h2 className="fascia"><span>{titoloTipo[round.tipo]}</span><span>{round.anno_vero ?? nomeAnno(round.anno)} · {nomePosizione(round.posizione, round.anno).toUpperCase()}</span></h2>
      <p className="sq-domanda">{round.tipo === 'prezzo' ? `Quanto costava? ${round.testo}` : round.testo}</p>
      {round.tipo === 'prezzo' && !esito && (immagine ? <img className="sq-oggetto" src={immagine} alt="" /> : <p className="sq-oggetto sq-mistero" aria-hidden>?</p>)}
      {round.opzioni && (
        <ol className="sq-opzioni">
          {round.opzioni.map((testo, i) => (
            <li key={i} className={esito ? (round.giusta === i + 1 ? 'giusta' : 'spenta') : ''}>
              <span>{LETTERE[i]}</span><span>{testo}</span>
              {esito && <span className="sq-quanti">{round.esiti?.filter((e) => e.scelta === i + 1).length || ''}</span>}
            </li>
          ))}
        </ol>
      )}
      {esito ? (
        <div className="sq-esito">
          {round.tipo === 'prezzo' && <p className="sq-prezzo-giusto giallo">{soluzione(round)}</p>}
          <ul>
            {round.esiti?.filter((e) => e.punti > 0).map((e) => (
              <li key={e.p} className={e.ok ? 'verde' : ''}>
                {nome(e.p)}{e.valore !== null && ` · ${lire(e.valore)}`}{!senzaPunti(round.anno) && <span className="giallo"> +{e.punti}</span>}
              </li>
            ))}
            {!round.esiti?.some((e) => e.ok) && <li className="rosso">Non l'ha azzeccata nessuno</li>}
          </ul>
        </div>
      ) : (
        <>
          <Tempo fase={fase} secondi={secondi} resta={resta} />
          <p className="sq-piede">{round.risposto.length === 1 ? '1 risposta' : `${round.risposto.length} risposte`}{manca && ' · Estratto non trovato: la regia può annullare la domanda'}</p>
        </>
      )}
    </section>
  )
}
