import { useState } from 'react'
import { chiama } from '../../comune/diretta'
import { usePersone } from '../../comune/persone'
import { Conferma } from '../../regia/Conferma'
import { lire } from '../squizz/motore'
import { AVVISI, useAsta } from './motore'

const STATI = { aperto: 'Lotto aperto', sospeso: 'In pausa', venduto: 'Venduto', invenduto: 'Nessuna offerta', annullato: 'Ritirato' }

export default function Regia() {
  const a = useAsta(3_000)
  const { nome } = usePersone()
  const [errore, setErrore] = useState<string | null>(null)
  if (!a) return <p>Attendere, prego...</p>
  const { lotto, premio, stato } = a
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    setErrore(await chiama('asta_regia', { azione, valori }))
    a.ricarica()
  }
  const inCorso = lotto?.stato === 'aperto' || lotto?.stato === 'sospeso'
  const tempi = (testo: string, chiave: 'prima_s' | 'rilancio_s', valori: number[]) => (
    <div className="scelte sq-tempi"><span>{testo}</span>
      {valori.map((v) => <button key={v} className={stato[chiave] === v ? 'tasto-giallo' : ''} aria-pressed={stato[chiave] === v} onClick={() => comanda('imposta', { [chiave]: v })}>{v} s</button>)}
    </div>
  )
  return (
    <>
      <h2 className="fascia"><span>ASTA</span><span>{a.lotti.filter((l) => l.stato === 'venduto').length} venduti</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {lotto && (
        <p>{STATI[lotto.stato]}: {premio}{lotto.offerta && `, ${lire(lotto.offerta)} da ${nome(lotto.migliore)}`}
          {lotto.stato === 'aperto' && ` · ${a.avviso ? AVVISI[a.avviso] : `${a.secondi} s`}`}</p>
      )}
      <div className="scelte">
        {!inCorso && <button className="tasto-verde" onClick={() => comanda('apri')}>{lotto ? 'Prossimo lotto' : 'Apri il primo lotto'}</button>}
        {lotto?.stato === 'aperto' && <button className="tasto-rosso" onClick={() => comanda('sospendi')}>Pausa</button>}
        {lotto?.stato === 'sospeso' && <button className="tasto-verde" onClick={() => comanda('riprendi')}>Riprendi</button>}
        {inCorso && lotto.offerte.length > 0 && <button onClick={() => comanda('togli_offerta')}>Togli l'ultima puntata</button>}
        {inCorso && <Conferma testo="Ritira il lotto" domanda="Il lotto torna tra quelli da vendere?" fai={() => comanda('ritira')} />}
      </div>
      {tempi('Per rilanciare', 'rilancio_s', [7, 10, 15])}
      {tempi('Prima offerta', 'prima_s', [15, 20, 30])}
      <label className="spunta">
        <input type="checkbox" checked={stato.un_lotto_a_testa} onChange={(e) => comanda('imposta', { un_lotto_a_testa: e.target.checked })} />
        Un solo lotto a testa
      </label>
      <ul className="movimenti">
        {a.lotti.filter((l) => l.stato === 'venduto').map((l) => (
          <li key={l.id}><span>{a.gadget.find((g) => g.id === l.gadget_id)?.etichetta}: {nome(l.migliore)}, {lire(l.offerta!)}</span>
            <Conferma className="piccolo" testo="Annulla" domanda="Restituisco le lire?" fai={() => comanda('annulla_vendita', { lotto: l.id })} /></li>
        ))}
      </ul>
      <details><summary>Lire di tutti</summary>
        <ul className="movimenti">{a.portafogli.map((p) => <li key={p.profilo_id}><span>{p.nome}</span><span>{lire(p.lire)}</span></li>)}</ul>
      </details>
    </>
  )
}
