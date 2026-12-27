import { useState } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, useDiretta } from '../../comune/diretta'
import { oraItaliana, useAdesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { useSessione } from '../../comune/sessione'
import { Conferma } from '../../regia/Conferma'
import { lire } from '../squizz/motore'
import { TABELLE, comeAndata, useMissioni } from './motore'

type Segreta = { id: number; profilo_id: string; stato: string; creata_il: string; testimone_id: string | null; accuse_in_attesa: { id: number; da: string }[] }
type Decisione = { id: number; testo: string; annullata: boolean; creata_il: string }

const prezzi = (attuale: number) => [...new Set([0, 5_000, 10_000, 20_000, 30_000, 50_000, attuale])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x ? lire(x) : 'gratis'}</option>)

/** Chi tiene la regia gioca: delle missioni ancora segrete qui si vedono solo persona, stato e durata. */
export default function Regia() {
  const g = useMissioni()
  const { persone, nome } = usePersone()
  const { profilo } = useSessione()
  const ora = useAdesso(5_000)
  const [errore, setErrore] = useState<string | null>(null)
  const [dietro, ricaricaDietro] = useDiretta(TABELLE, async () => {
    const [e, d] = await Promise.all([
      supabase.rpc('missioni_elenco'),
      supabase.from('missioni_decisioni').select('id, testo, annullata, creata_il').order('id', { ascending: false }).limit(8),
    ])
    return e.data && d.data ? { segrete: e.data as Segreta[], decisioni: d.data as Decisione[] } : null
  }, 4_000)
  if (!g || !dietro) return <p>Attendere, prego...</p>
  const { stato } = g
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    setErrore(await chiama('missioni_regia', { azione, valori }))
    g.ricarica()
    ricaricaDietro()
  }
  const daQuanto = (d: string) => { const m = Math.max(0, Math.round((ora - Date.parse(d)) / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
  const svelate = g.missioni.filter((m) => m.svelata_il).reverse()
  return (
    <>
      <h2 className="fascia"><span>MISSIONI</span><span>{stato.attive ? (stato.pausa ? 'in pausa' : 'in corso') : 'spente'}</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <div className="scelte">
        {!stato.attive && <button className="tasto-verde" onClick={() => comanda('imposta', { attive: true, pausa: false })}>Dai le missioni a tutti</button>}
        {stato.attive && <button onClick={() => comanda('imposta', { pausa: !stato.pausa })}>{stato.pausa ? 'Riprendi' : 'Pausa'}</button>}
        {stato.attive && <button onClick={() => comanda('recap')}>Recap in TV</button>}
        {stato.attive && <Conferma testo="Chiudi e gran finale" domanda="Svelo tutto in TV e chiudo le missioni?" fai={() => comanda('finale')} />}
      </div>

      {g.contestazioni.filter((c) => c.stato === 'aperta' || c.stato === 'al_voto').map((c) => {
        const m = g.missioni.find((x) => x.id === c.missione_id)
        if (!m) return null
        const ioDiMezzo = [c.da, m.profilo_id, m.testimone_id].includes(profilo!.id)
        return (
          <div key={c.id} className="regia-caso">
            <p><b>{nome(c.da)}</b> contesta la missione di <b>{nome(m.profilo_id)}</b>: «{c.frase}»</p>
            <p>{m.titolo}. {m.testo} Riuscita quando: {m.riuscita} {m.testimone_id && `Testimone: ${nome(m.testimone_id)}.`}</p>
            {g.accuse.filter((a) => a.missione_id === m.id).map((a) => <p key={a.id}>{nome(a.da)} aveva scritto: «{a.frase}» ({a.stato === 'giusta' ? 'ammesso' : 'negato'})</p>)}
            {c.stato === 'al_voto' ? <p className="ciano">Al voto: {Object.keys(c.voti).length} voti arrivati</p> : (
              <div className="scelte">
                {!ioDiMezzo && <><button className="tasto-verde" onClick={() => comanda('giudica', { contestazione: c.id, vale: true })}>Vale</button>
                  <button className="tasto-rosso" onClick={() => comanda('giudica', { contestazione: c.id, vale: false })}>Non vale</button></>}
                <button className="tasto-giallo" onClick={() => comanda('al_voto', { contestazione: c.id })}>Al voto</button>
                {ioDiMezzo && <span className="nota">Ci sei di mezzo tu: decidono gli altri.</span>}
              </div>
            )}
          </div>
        )
      })}

      <ul className="movimenti">
        {dietro.segrete.filter((m) => m.stato !== 'cambiata' && m.stato !== 'fallita').map((m) => (
          <li key={m.id}>
            <span>{nome(m.profilo_id)}: {m.stato === 'da_confermare' ? `aspetta ${nome(m.testimone_id)}` : 'in corso'}, da {daQuanto(m.creata_il)}
              {m.accuse_in_attesa.map((a) => ` · ${nome(a.da)} prova a sgamare`)}</span>
            {m.stato === 'da_confermare'
              ? <select value="" onChange={(e) => comanda('testimone', { missione: m.id, chi: e.target.value })} aria-label="Cambia testimone"><option value="">Altro testimone</option>{persone.filter((p) => p.id !== m.profilo_id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
              : <Conferma className="piccolo" testo="Missione nuova" domanda="Gratis, senza consumare niente?" fai={() => comanda('nuova', { chi: m.profilo_id })} />}
          </li>
        ))}
      </ul>
      {svelate.length > 0 && (
        <details><summary>Svelate: {svelate.length}</summary>
          <ul className="movimenti">
            {svelate.map((m) => (
              <li key={m.id}><span>{nome(m.profilo_id)}: {m.titolo}, {comeAndata(m)}</span>
                <span className="scelte">
                  {g.accuse.filter((a) => a.missione_id === m.id && a.stato !== 'in_attesa').map((a) => (
                    <button key={a.id} className="piccolo" onClick={() => comanda('rettifica', { accusa: a.id, giusta: a.stato !== 'giusta' })}>
                      Sgamata di {nome(a.da)}: {a.stato === 'giusta' ? 'rendila infondata' : 'rendila giusta'}</button>
                  ))}
                  <Conferma className="piccolo" testo="Riapri" domanda="Torna in corso?" fai={() => comanda('riapri', { missione: m.id })} />
                </span></li>
            ))}
          </ul>
        </details>
      )}
      {dietro.decisioni.length > 0 && (
        <details><summary>Ultime decisioni</summary>
          <ul className="movimenti">
            {dietro.decisioni.map((d) => <li key={d.id}><span>{oraItaliana(Date.parse(d.creata_il))} {d.testo}{d.annullata && ' (annullata)'}</span>{!d.annullata && <button className="piccolo" onClick={() => comanda('annulla', { decisione: d.id })}>Annulla</button>}</li>)}
          </ul>
        </details>
      )}
      <details><summary>Lire: {g.spese.length} acquisti</summary>
        <div className="scelte">
          <label>Primo cambio pagato <select value={stato.cambio_lire} onChange={(e) => comanda('imposta', { cambio_lire: Number(e.target.value) })}>{prezzi(stato.cambio_lire)}</select></label>
          <label>Prima missione extra <select value={stato.missione_lire} onChange={(e) => comanda('imposta', { missione_lire: Number(e.target.value) })}>{prezzi(stato.missione_lire)}</select></label>
        </div>
        <p className="nota">Ogni acquisto dopo il primo costa il doppio.</p>
        <ul className="movimenti">
          {[...g.spese].reverse().map((s) => <li key={s.id}><span>{nome(s.profilo_id)}: {s.motivo}, {lire(-s.lire)}</span><button className="piccolo" onClick={() => comanda('rimborsa', { spesa: s.id })}>Rimborsa</button></li>)}
        </ul>
      </details>
      <Conferma className="discreto" testo="Azzera tutte le missioni" domanda="Cancello missioni, accuse e punti delle missioni?" fai={() => comanda('azzera')} />
    </>
  )
}
