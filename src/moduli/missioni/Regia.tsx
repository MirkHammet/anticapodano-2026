import { useState } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, useDiretta } from '../../comune/diretta'
import { oraItaliana, useAdesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { useSessione } from '../../comune/sessione'
import { Conferma } from '../../regia/Conferma'
import { Attendi, Errore, Gruppo, Luce } from '../../regia/Pezzi'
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
  const [scelto, setScelto] = useState<string | null>(null)
  const [dietro, ricaricaDietro] = useDiretta(TABELLE, async () => {
    const [e, d] = await Promise.all([
      supabase.rpc('missioni_elenco'),
      supabase.from('missioni_decisioni').select('id, testo, annullata, creata_il').order('id', { ascending: false }).limit(12),
    ])
    return e.data && d.data ? { segrete: e.data as Segreta[], decisioni: d.data as Decisione[] } : null
  }, 4_000)
  if (!g || !dietro) return <Attendi />
  const { stato } = g
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    setErrore(await chiama('missioni_regia', { azione, valori }))
    g.ricarica()
    ricaricaDietro()
  }
  const daQuanto = (d: string) => { const m = Math.max(0, Math.round((ora - Date.parse(d)) / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
  const segreteDi = (chi: string) => dietro.segrete.filter((m) => m.profilo_id === chi && m.stato !== 'cambiata' && m.stato !== 'fallita')
  const svelateDi = (chi: string) => g.missioni.filter((m) => m.profilo_id === chi && m.svelata_il).reverse()
  const comeSta = (m: Segreta) => `${m.stato === 'da_confermare' ? `aspetta ${nome(m.testimone_id)}` : 'in corso'}, da ${daQuanto(m.creata_il)}${m.accuse_in_attesa.map((a) => `, ${nome(a.da)} prova a sgamare`).join('')}`
  const aperte = g.contestazioni.filter((c) => c.stato === 'aperta' || c.stato === 'al_voto')

  // La scheda di una persona: tutto ciò che si può sistemare di lei, senza mai dire cosa deve fare.
  if (scelto) {
    const segrete = segreteDi(scelto)
    const svelate = svelateDi(scelto)
    const spese = g.spese.filter((s) => s.profilo_id === scelto).reverse()
    return (
      <>
        <Errore testo={errore} />
        <div className="riga largo"><button onClick={() => setScelto(null)}>Torna all'elenco</button><b className="regia-annone">{nome(scelto)}</b></div>
        <Gruppo largo titolo="Missioni ancora segrete" spiega="Cambia testimone: se chi deve confermare non risponde, è sparito o ha sbagliato, la conferma passa a un altro. Missione nuova: se la sua è impossibile o si è bruciata per sbaglio, gliene do un'altra gratis, senza consumare il suo cambio.">
          <ul className="regia-lista">
            {segrete.map((m) => (
              <li key={m.id}><Luce di={m.stato === 'da_confermare' ? 'giallo' : 'spenta'} /><span className="cresce">{comeSta(m)}</span>
                {m.stato === 'da_confermare' && <select value="" onChange={(e) => comanda('testimone', { missione: m.id, chi: e.target.value })} aria-label="Cambia testimone"><option value="">Cambia testimone</option>{persone.filter((p) => p.id !== scelto).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>}</li>
            ))}
            {!segrete.length && <li>Nessuna.</li>}
          </ul>
          <Conferma testo="Missione nuova" domanda="Gratis, senza consumare niente?" fai={() => comanda('nuova', { chi: scelto })} />
        </Gruppo>
        <Gruppo largo titolo={`Svelate: ${svelate.length}`} spiega="Se una sgamata è stata giudicata male la giri qui, e i punti si rifanno da soli. Riapri rimette la missione in corso.">
          <ul className="regia-lista">
            {svelate.map((m) => (
              <li key={m.id}><Luce di={m.stato === 'riuscita' && m.valida ? 'verde' : 'rosso'} /><span className="cresce"><b>{m.titolo}</b>: {comeAndata(m)}</span>
                {g.accuse.filter((a) => a.missione_id === m.id && a.stato !== 'in_attesa').map((a) => (
                  <button key={a.id} onClick={() => comanda('rettifica', { accusa: a.id, giusta: a.stato !== 'giusta' })}>
                    Sgamata di {nome(a.da)}: {a.stato === 'giusta' ? 'rendila infondata' : 'rendila giusta'}</button>
                ))}
                <Conferma testo="Riapri" domanda="Torna in corso?" fai={() => comanda('riapri', { missione: m.id })} /></li>
            ))}
            {!svelate.length && <li>Nessuna.</li>}
          </ul>
        </Gruppo>
        <Gruppo largo titolo={`Lire: ${spese.length} ${spese.length === 1 ? 'acquisto' : 'acquisti'}`} spiega="Cambi e missioni extra pagati in lire. Rimborsa restituisce i soldi.">
          <ul className="regia-lista">
            {spese.map((s) => <li key={s.id}><span className="cresce">{s.motivo}, {lire(-s.lire)}</span><button onClick={() => comanda('rimborsa', { spesa: s.id })}>Rimborsa</button></li>)}
            {!spese.length && <li>Nessuno.</li>}
          </ul>
        </Gruppo>
      </>
    )
  }

  return (
    <>
      <Errore testo={errore} />
      <Gruppo titolo={`Missioni ${stato.attive ? (stato.pausa ? 'in pausa' : 'in corso') : 'spente'}`} spiega="Recap fa vedere in TV a che punto siete, senza svelare niente. Gran finale svela tutto e chiude: lo decidi tu, non c'è un orario.">
        {stato.attive ? <>
          <div className="regia-due">
            <button aria-pressed={stato.pausa} onClick={() => comanda('imposta', { pausa: !stato.pausa })}>{stato.pausa ? 'Riprendi' : 'Pausa'}</button>
            <button onClick={() => comanda('recap')}>Recap in TV</button>
          </div>
          <Conferma className="pericolo" testo="Chiudi e gran finale" domanda="Svelo tutto in TV e chiudo le missioni?" fai={() => comanda('finale')} />
        </> : <button className="w98-principale" onClick={() => comanda('imposta', { attive: true, pausa: false })}>Dai le missioni a tutti</button>}
        <h4>Contestazioni aperte: {aperte.length}</h4>
        {aperte.map((c) => {
          const m = g.missioni.find((x) => x.id === c.missione_id)
          if (!m) return null
          const ioDiMezzo = [c.da, m.profilo_id, m.testimone_id].includes(profilo!.id)
          return (
            <div key={c.id} className="regia-caso w98-incavo">
              <p><b>{nome(c.da)} contro {nome(m.profilo_id)}</b><span>«{c.frase}»</span></p>
              <p>{m.titolo}. {m.testo} Riuscita quando: {m.riuscita} {m.testimone_id && `Testimone: ${nome(m.testimone_id)}.`}</p>
              {g.accuse.filter((a) => a.missione_id === m.id).map((a) => <p key={a.id}>{nome(a.da)} aveva scritto: «{a.frase}» ({a.stato === 'giusta' ? 'ammesso' : 'negato'})</p>)}
              {c.stato === 'al_voto' ? <p><b>Al voto: {Object.keys(c.voti).length} voti arrivati</b></p> : (
                <div className="scelte">
                  {!ioDiMezzo && <><button onClick={() => comanda('giudica', { contestazione: c.id, vale: true })}>Vale</button>
                    <button className="pericolo" onClick={() => comanda('giudica', { contestazione: c.id, vale: false })}>Non vale</button></>}
                  <button onClick={() => comanda('al_voto', { contestazione: c.id })}>Al voto</button>
                  {ioDiMezzo && <span className="nota">Ci sei di mezzo tu: decidono gli altri.</span>}
                </div>
              )}
            </div>
          )
        })}
      </Gruppo>
      <Gruppo titolo="A che punto sono" spiega="Tocca un nome per aprire la sua scheda: lì cambi testimone, dai una missione nuova, correggi sgamate e rimborsi le lire.">
        <ul className="regia-chi">
          {persone.map((p) => {
            const segrete = segreteDi(p.id)
            const fatte = svelateDi(p.id)
            const aspetta = segrete.some((m) => m.stato === 'da_confermare' || m.accuse_in_attesa.length)
            return (
              <li key={p.id}><button onClick={() => setScelto(p.id)}><Luce di={aspetta ? 'giallo' : segrete.length ? 'spenta' : fatte.length ? 'verde' : 'spenta'} /><b>{p.nome}</b>
                <span>{segrete.map(comeSta).join('; ') || (fatte.length ? comeAndata(fatte[0]) : 'nessuna missione')}{segrete.length > 0 && fatte.length > 0 && `; svelate ${fatte.length}`}</span></button></li>
            )
          })}
        </ul>
      </Gruppo>
      <Gruppo titolo="Ultime decisioni" spiega="Annullare rimette tutto com'era, punti compresi. Gli acquisti in lire si rimborsano dalla scheda di ognuno.">
        <ul className="regia-lista">
          {dietro.decisioni.map((d) => <li key={d.id}><span className="cresce">{oraItaliana(Date.parse(d.creata_il))} {d.testo}{d.annullata && ' (annullata)'}</span>{!d.annullata && <button onClick={() => comanda('annulla', { decisione: d.id })}>Annulla</button>}</li>)}
          {!dietro.decisioni.length && <li>Ancora nessuna.</li>}
        </ul>
      </Gruppo>
      <Gruppo titolo="Prezzi e azzeramento" spiega="Il primo cambio è gratis. Ogni acquisto dopo il primo costa il doppio.">
        <label className="fianco">Primo cambio pagato <select value={stato.cambio_lire} onChange={(e) => comanda('imposta', { cambio_lire: Number(e.target.value) })}>{prezzi(stato.cambio_lire)}</select></label>
        <label className="fianco">Prima missione extra <select value={stato.missione_lire} onChange={(e) => comanda('imposta', { missione_lire: Number(e.target.value) })}>{prezzi(stato.missione_lire)}</select></label>
        <Conferma className="pericolo" testo="Azzera tutte le missioni" domanda="Cancello missioni, accuse e punti delle missioni?" fai={() => comanda('azzera')} />
      </Gruppo>
    </>
  )
}
