import { useState } from 'react'
import { usePersone } from '../../comune/persone'
import { useSerata } from '../../comune/serata'
import { Conferma } from '../../regia/Conferma'
import { comandaIcone, useIcone } from './motore'

/** Mostra solo chi è già sul ring in TV, mai le icone in arrivo. */
export default function Regia() {
  const { serata } = useSerata()
  const { persone } = usePersone()
  const { stato, scontro: c, fase, secondi, ricarica } = useIcone(null)
  const [errore, setErrore] = useState<string | null>(null)
  if (!serata || !stato) return <p>Attendere, prego...</p>
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => { setErrore(await comandaIcone(azione, valori)); ricarica() }
  const inCorso = fase === 'vota' || fase === 'conti'
  return (
    <>
      <h2 className="fascia"><span>SCONTRO TRA ICONE</span><span>{inCorso ? `${secondi} s` : stato.attivo ? 'tra poco il prossimo' : 'fermo'}</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {c && <p>{c.a.nome} contro {c.b.nome}: {inCorso ? `hanno votato in ${c.votato.length} su ${persone.length}` : `${c.voti_a} a ${c.voti_b}, vince ${c.vince === c.a.id ? c.a.nome : c.b.nome}`}</p>}
      <div className="scelte">
        {inCorso ? <>
          <button onClick={() => comanda('tempo')}>+10 secondi</button>
          <button onClick={() => comanda('chiudi')}>Chiudi il voto</button>
        </> : serata.anno && serata.anno > 1989 ? <button className="tasto-verde" onClick={() => comanda('avvia', { anno: serata.anno })}>Avvia le icone del {serata.anno}</button>
          : <p>Prima scegli l'anno nella scheda Serata.</p>}
        {c && <Conferma testo="Rifai lo scontro" domanda="Si rivota da capo?" fai={() => comanda('rifai')} />}
      </div>
      <p>Tempo per votare:</p>
      <div className="scelte">
        {[15, 20, 30].map((s) => <button key={s} className={s === stato.voto_s ? 'tasto-giallo' : ''} aria-pressed={s === stato.voto_s} onClick={() => comanda('imposta', { voto_s: s })}>{s} s</button>)}
      </div>
      <p className="nota">Prima si sfidano le due dell'anno, poi chi vince affronta la campionessa in carica. Non dà punti.</p>
    </>
  )
}
