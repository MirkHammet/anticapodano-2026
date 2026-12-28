import { useState } from 'react'
import { usePersone } from '../../comune/persone'
import { useSerata } from '../../comune/serata'
import { Led } from '../../comune/win98/Win98'
import { Conferma } from '../../regia/Conferma'
import { Attendi, Errore, Gruppo, durata } from '../../regia/Pezzi'
import { comandaIcone, useIcone } from './motore'

/** Mostra solo chi è già sul ring in TV, mai le icone in arrivo. */
export default function Regia() {
  const { serata } = useSerata()
  const { persone } = usePersone()
  const { stato, scontro: c, fase, secondi, ricarica } = useIcone(null)
  const [errore, setErrore] = useState<string | null>(null)
  if (!serata || !stato) return <Attendi />
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => { setErrore(await comandaIcone(azione, valori)); ricarica() }
  const inCorso = fase === 'vota' || fase === 'conti'
  const lato = (chi: 'a' | 'b') => c && (
    <div className={!inCorso && c.vince === c[chi].id ? 'vince' : ''}><b>{c[chi].nome}</b><span>{c[chi].anno}{!inCorso && `, ${chi === 'a' ? c.voti_a : c.voti_b} voti`}</span></div>
  )
  return (
    <>
      <Errore testo={errore} />
      <Gruppo titolo="Sul ring" spiega="Prima si sfidano le due icone dell'anno, poi chi vince affronta la campionessa in carica. Non dà punti.">
        {c ? <div className="ic-regia-ring">{lato('a')}<strong>VS</strong>{lato('b')}</div> : <p>Ancora nessuno scontro.</p>}
        <div className="riga">
          <Led testo={inCorso ? String(secondi).padStart(3, '0') : '---'} alto={66} nome="Secondi" />
          <p className="cresce"><b>{inCorso ? 'Si vota' : fase === 'pari' ? 'Pareggio, tra poco si rivota' : stato.attivo ? 'Tra poco il prossimo' : 'Fermo'}</b>{inCorso && c && <span>hanno votato in {c.votato.length} su {persone.length}</span>}</p>
        </div>
        {inCorso ? <div className="regia-due">
          <button onClick={() => comanda('tempo')}>+10 secondi</button>
          <button className="w98-principale" onClick={() => comanda('chiudi')}>Chiudi il voto</button>
        </div> : serata.anno && serata.anno > 1989 ? <button className="w98-principale" onClick={() => comanda('avvia', { anno: serata.anno })}>Avvia le icone del {serata.anno}</button>
          : <p>Prima scegli un anno dal 1990 nella scheda Serata.</p>}
        {c && <Conferma className="pericolo" testo="Rifai lo scontro" domanda="Si rivota da capo?" fai={() => comanda('rifai')} />}
      </Gruppo>
      <Gruppo titolo="Tempo per votare" spiega="Vale dal prossimo scontro. Se volete litigare con calma mettete 2 minuti: quando avete finito, Chiudi il voto.">
        <div className="regia-tempi" role="group" aria-label="Tempo per votare">
          {[15, 20, 30, 45, 60, 90, 120].map((s) => <button key={s} aria-pressed={s === stato.voto_s} onClick={() => comanda('imposta', { voto_s: s })}>{durata(s)}</button>)}
        </div>
      </Gruppo>
    </>
  )
}
