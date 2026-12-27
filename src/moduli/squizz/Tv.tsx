import { useClassifica } from '../../comune/serata'
import { lire, nomePosizione, soluzione, titoloTipo, useClassificaAnno, useSquizz } from './motore'
import { useAnnunciaEstratti, useEstratto } from './estratti'
import { Tempo } from './Tempo'
import './squizz.css'

const LETTERE = ['A', 'B', 'C', 'D']

export default function Tv() {
  const { stato, round, fase, secondi, resta } = useSquizz(0)
  const persone = useClassifica()
  const anno = useClassificaAnno(stato?.anno ?? null, fase === 'fine')
  useAnnunciaEstratti()
  const { manca } = useEstratto(round, fase)
  const nome = (id: string) => persone?.find((p) => p.profilo_id === id)?.nome ?? '...'

  if (!stato) return <p className="ciano sq-messaggio">Attendere, prego...</p>
  if (fase === 'fine') return (
    <section className="sq">
      <h2 className="fascia"><span>SQUIZZ {stato.anno}</span><span>{stato.anno === 1989 ? 'SENZA PUNTI' : 'PUNTI'}</span></h2>
      <ol className="righe sq-anno">
        {anno?.map((r, i) => <li key={r.p}><span className="verde">{i + 1}</span><span>{nome(r.p)}</span><span className="giallo">{stato.anno === 1989 ? `${r.giuste} giuste` : r.punti}</span></li>)}
      </ol>
    </section>
  )
  if (!round || fase === 'fermo') return <p className="sq-messaggio">SQUIZZ {stato.anno}<br />Telefoni in mano</p>
  if (fase === 'pausa') return <p className="sq-messaggio">SQUIZZ IN PAUSA</p>
  if (fase === 'annullata') return <p className="sq-messaggio">Domanda annullata, non vale per nessuno.</p>

  const esito = fase === 'esito'
  return (
    <section className="sq sq-tv">
      <h2 className="fascia"><span>{titoloTipo[round.tipo]}</span><span>{round.anno} · {nomePosizione(round.posizione).toUpperCase()}</span></h2>
      <p className="sq-domanda">{round.tipo === 'prezzo' ? `Quanto costava? ${round.testo}` : round.testo}</p>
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
                {nome(e.p)}{e.valore !== null && ` · ${lire(e.valore)}`}{round.anno > 1989 && <span className="giallo"> +{e.punti}</span>}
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
