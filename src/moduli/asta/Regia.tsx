import { useState } from 'react'
import { chiama } from '../../comune/diretta'
import { usePersone } from '../../comune/persone'
import { Conferma } from '../../regia/Conferma'
import { Led, due } from '../../comune/win98/Win98'
import { Attendi, Errore, Gruppo, Scelta } from '../../regia/Pezzi'
import { lire, migliaia } from '../squizz/motore'
import { AVVISI, useAsta } from './motore'

const STATI = { aperto: 'Lotto aperto', sospeso: 'In pausa', venduto: 'Venduto', invenduto: 'Nessuna offerta', annullato: 'Ritirato' }

export default function Regia() {
  const a = useAsta(3_000)
  const { nome } = usePersone()
  const [errore, setErrore] = useState<string | null>(null)
  if (!a) return <Attendi />
  const { lotto, premio, stato } = a
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    setErrore(await chiama('asta_regia', { azione, valori }))
    a.ricarica()
  }
  const inCorso = lotto?.stato === 'aperto' || lotto?.stato === 'sospeso'
  const venduti = a.lotti.filter((l) => l.stato === 'venduto')
  return (
    <>
      <Errore testo={errore} />
      <Gruppo titolo="Adesso" spiega="Ogni offerta fa ripartire il tempo. Cosa c'è in vendita lo vedi quando il lotto si apre, come tutti. Il gacha venduto va in coda e lo consegni tu.">
        <div className="riga">
          <Led testo={due(lotto?.stato === 'aperto' ? a.secondi : null)} alto={66} nome="Secondi" />
          <p className="cresce"><b>{lotto?.offerta ? lire(lotto.offerta) : lotto ? 'Nessuna offerta' : 'Asta da aprire'}</b>
            {lotto && <span>{STATI[lotto.stato]}: {premio}{lotto.offerta && `, ${nome(lotto.migliore)}`}{lotto.stato === 'aperto' && a.avviso && `. ${AVVISI[a.avviso]}`}</span>}</p>
        </div>
        {!inCorso && <button className="w98-principale" onClick={() => comanda('apri')}>{lotto ? 'Prossimo lotto' : 'Apri il primo lotto'}</button>}
        {inCorso && <div className="regia-due">
          {lotto.stato === 'aperto' ? <button onClick={() => comanda('sospendi')}>Pausa</button> : <button className="w98-principale" onClick={() => comanda('riprendi')}>Riprendi</button>}
          <button disabled={!lotto.offerte.length} onClick={() => comanda('togli_offerta')}>Togli l'ultima puntata</button>
        </div>}
        {inCorso && <Conferma className="pericolo" testo="Ritira il lotto" domanda="Il lotto torna tra quelli da vendere?" fai={() => comanda('ritira')} />}
        <Scelta nome="Per rilanciare" valori={[7, 10, 15]} attuale={stato.rilancio_s} fai={(v) => comanda('imposta', { rilancio_s: v })} scrivi={(v) => `${v} s`} />
        <Scelta nome="Prima offerta" valori={[15, 20, 30]} attuale={stato.prima_s} fai={(v) => comanda('imposta', { prima_s: v })} scrivi={(v) => `${v} s`} />
        <label className="spunta">
          <input type="checkbox" checked={stato.un_lotto_a_testa} onChange={(e) => comanda('imposta', { un_lotto_a_testa: e.target.checked })} />
          Un solo lotto a testa
        </label>
      </Gruppo>
      <div className="regia-colonna">
      <Gruppo titolo="Lire in tasca">
        <ul className="regia-lire w98-incavo">{a.portafogli.map((p) => <li key={p.profilo_id}><span>{p.nome}</span><b>{migliaia(p.lire)}</b></li>)}</ul>
      </Gruppo>
      <Gruppo className="riempie" titolo={`Venduti: ${venduti.length}`} spiega="Se annulli una vendita le lire tornano a chi ha comprato e il pezzo torna in vendita.">
        <ul className="regia-lista scorre">
          {venduti.map((l) => (
            <li key={l.id}><span className="cresce">{a.gadget.find((g) => g.id === l.gadget_id)?.etichetta}: {nome(l.migliore)}, {lire(l.offerta!)}</span>
              <Conferma testo="Annulla" domanda="Restituisco le lire?" fai={() => comanda('annulla_vendita', { lotto: l.id })} /></li>
          ))}
          {!venduti.length && <li>Ancora niente.</li>}
        </ul>
      </Gruppo>
      </div>
    </>
  )
}
