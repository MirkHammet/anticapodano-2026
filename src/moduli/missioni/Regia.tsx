import { useState } from 'react'
import { supabase } from '../../comune/supabase'
import { chiama, useDiretta, useFonte } from '../../comune/diretta'
import { oraItaliana, useAdesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { useSessione } from '../../comune/sessione'
import { Conferma } from '../../regia/Conferma'
import { Attendi, Errore, Gruppo, Luce } from '../../regia/Pezzi'
import { lire } from '../squizz/motore'
import { comeAndata, elenco, useMissioni, type Segreta } from './motore'

type Decisione = { id: number; testo: string; annullata: boolean; creata_il: string }

const prezzi = (attuale: number) => [...new Set([0, 5_000, 10_000, 20_000, 30_000, 50_000, attuale])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x ? lire(x) : 'gratis'}</option>)

/** Chi tiene la regia gioca: delle missioni ancora segrete qui si vedono solo persona, stato e durata. */
// Chi ha provato due volte sulla stessa missione ha un tasto solo: quello dell'accusa accolta, se c'è, o dell'ultima.
const unaATesta = <A extends { da: string; stato: string }>(accuse: A[]) => [...new Map(
  [...accuse].sort((a, b) => Number(a.stato === 'giusta') - Number(b.stato === 'giusta')).map((a) => [a.da, a]),
).values()]

export default function Regia() {
  const g = useMissioni()
  const { persone, nome } = usePersone()
  const { profilo } = useSessione()
  const ora = useAdesso(5_000)
  const [errore, setErrore] = useState<string | null>(null)
  const [scelto, setScelto] = useState<string | null>(null)
  const [storico, setStorico] = useState(false)
  const [segrete, ricaricaSegrete] = useFonte(elenco)
  const [decisioni, ricaricaDecisioni] = useDiretta(['missioni', 'missioni_accuse', 'missioni_contestazioni'], async () =>
    (await supabase.from('missioni_decisioni').select('id, testo, annullata, creata_il').order('id', { ascending: false }).limit(40)).data as Decisione[] | null, 10_000, { fisso: true })
  if (!g || !segrete || !decisioni) return <Attendi />
  const { stato } = g
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    setErrore(await chiama('missioni_regia', { azione, valori }))
    g.ricarica()
    ricaricaSegrete()
    ricaricaDecisioni()
  }
  const daQuanto = (d: string) => { const m = Math.max(0, Math.round((ora - Date.parse(d)) / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
  const segreteDi = (chi: string) => segrete.filter((m) => m.profilo_id === chi && m.stato !== 'cambiata' && m.stato !== 'fallita')
  const svelateDi = (chi: string) => g.missioni.filter((m) => m.profilo_id === chi && m.svelata_il).reverse()
  const comeSta = (m: Segreta) => m.accuse_in_attesa.length ? `${m.accuse_in_attesa.map((a) => nome(a.da)).join(' e ')} prova a sgamare: deve rispondere dal telefono`
    : m.stato === 'da_confermare' ? `Dice di averla fatta: deve confermare ${nome(m.testimone_id)}` : `Missione in corso da ${daQuanto(m.creata_il)}`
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
        <div className="regia-colonna">
          <Gruppo titolo="Adesso" spiega="Cosa deve fare resta segreto anche a te.">
            {segrete.map((m) => (
              <div key={m.id} className="regia-caso w98-incavo">
                <p>{comeSta(m)}</p>
                {m.stato === 'da_confermare' && <label className="fianco">{nome(m.testimone_id)} non risponde?
                  <select value="" onChange={(e) => comanda('testimone', { missione: m.id, chi: e.target.value })} aria-label="Cambia testimone"><option value="">Fai confermare a...</option>{persone.filter((p) => p.id !== scelto && p.id !== m.testimone_id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>}
              </div>
            ))}
            {!segrete.length && <p>Nessuna missione in corso.</p>}
            <p>{segrete.length ? 'È impossibile, o si è bruciata per sbaglio?' : 'Vuoi dargliene una?'}</p>
            <Conferma testo="Dagli una missione nuova" domanda="Gratis, non gli costa il cambio?" fai={() => comanda('nuova', { chi: scelto })} />
          </Gruppo>
          <Gruppo titolo={`Lire: ${spese.length} ${spese.length === 1 ? 'acquisto' : 'acquisti'}`} spiega="Cambi e missioni in più pagati in lire.">
            <ul className="regia-lista">
              {spese.map((s) => <li key={s.id}><span className="cresce">{s.motivo}, {lire(-s.lire)}</span><button onClick={() => comanda('rimborsa', { spesa: s.id })}>Rimborsa</button></li>)}
              {!spese.length && <li>Nessuno.</li>}
            </ul>
          </Gruppo>
        </div>
        <Gruppo className="riempie" titolo={`Missioni finite: ${svelate.length}`} spiega="Se una è stata giudicata male la correggi qui: i punti si rifanno da soli.">
          <ul className="regia-lista scorre">
            {svelate.map((m) => (
              <li key={m.id} className="mi-finita"><p><Luce di={m.stato === 'riuscita' && m.valida ? 'verde' : 'rosso'} /><span><b>{m.titolo}</b>: {comeAndata(m)}</span></p>
                <div className="scelte">
                  {unaATesta(g.accuse.filter((a) => a.missione_id === m.id && a.stato !== 'in_attesa')).map((a) => (
                    <button key={a.id} onClick={() => comanda('rettifica', { accusa: a.id, giusta: a.stato !== 'giusta' })}>
                      {a.stato === 'giusta' ? `${nome(a.da)} non l'aveva sgamata` : `${nome(a.da)} l'aveva sgamata davvero`}</button>
                  ))}
                  <Conferma testo="Rimettila in corso" domanda="Torna segreta?" fai={() => comanda('riapri', { missione: m.id })} />
                </div></li>
            ))}
            {!svelate.length && <li>Nessuna.</li>}
          </ul>
        </Gruppo>
      </>
    )
  }

  if (storico) {
    return (
      <>
        <Errore testo={errore} />
        <div className="riga largo"><button onClick={() => setStorico(false)}>Torna alle missioni</button></div>
        <Gruppo className="riempie" titolo="Storico" spiega="Annulla rimette tutto com'era prima di quella riga, punti compresi.">
          <ul className="regia-lista scorre">
            {decisioni.map((d) => <li key={d.id}><span className="cresce">{oraItaliana(Date.parse(d.creata_il))} {d.testo}{d.annullata && ' (annullata)'}</span>{!d.annullata && <button onClick={() => comanda('annulla', { decisione: d.id })}>Annulla</button>}</li>)}
            {!decisioni.length && <li>Ancora niente.</li>}
          </ul>
        </Gruppo>
        <Gruppo titolo="Prezzi e azzeramento" spiega="Il primo cambio è gratis. Ogni acquisto dopo il primo costa il doppio.">
          <label className="fianco">Primo cambio pagato <select value={stato.cambio_lire} onChange={(e) => comanda('imposta', { cambio_lire: Number(e.target.value) })}>{prezzi(stato.cambio_lire)}</select></label>
          <label className="fianco">Prima missione in più <select value={stato.missione_lire} onChange={(e) => comanda('imposta', { missione_lire: Number(e.target.value) })}>{prezzi(stato.missione_lire)}</select></label>
          <Conferma className="pericolo" testo="Azzera tutte le missioni" domanda="Cancello missioni, accuse e punti delle missioni?" fai={() => comanda('azzera')} />
        </Gruppo>
      </>
    )
  }

  return (
    <>
      <Errore testo={errore} />
      <div className="regia-colonna">
      <Gruppo titolo={`Missioni ${stato.attive ? (stato.pausa ? 'in pausa' : 'in corso') : 'spente'}`} spiega="Il recap mostra in TV a che punto siete, senza svelare niente. Il gran finale svela tutto e chiude: quando, lo decidi tu.">
        <div className="mi-comandi">
          {stato.attive ? <>
            <button aria-pressed={stato.pausa} onClick={() => comanda('imposta', { pausa: !stato.pausa })}>{stato.pausa ? 'Riprendi' : 'Pausa'}</button>
            <button onClick={() => comanda('recap')}>Recap in TV</button>
          </> : <button className="w98-principale" onClick={() => comanda('imposta', { attive: true, pausa: false })}>Dai le missioni a tutti</button>}
          <button onClick={() => setStorico(true)}>Storico e prezzi</button>
        </div>
        {stato.attive && <Conferma className="pericolo" testo="Gran finale" domanda="Svelo tutto in TV e chiudo?" fai={() => comanda('finale')} />}
      </Gruppo>
      <Gruppo className="riempie" titolo={`Da decidere: ${aperte.length}`} spiega={aperte.length ? "Qualcuno dice che una missione riuscita non vale. Decidi tu, o fai votare chi non c'entra." : undefined}>
        <div className="scorre mi-decidi">
        {!aperte.length && <>
          <p><b>Niente: non devi fare nulla.</b></p>
          <ol className="mi-regole">
            <li>Chi ha finito la missione sceglie un testimone, che conferma dal telefono.</li>
            <li>Chi sospetta di qualcuno prova a sgamarlo, e l'altro risponde dal telefono.</li>
            <li>Se qualcuno contesta una missione riuscita, compare qui e decidi tu.</li>
          </ol>
          <p className="nota">Qualcosa è andato storto? Tocca il nome della persona, qui a destra.</p>
        </>}
        {aperte.map((c) => {
          const m = g.missioni.find((x) => x.id === c.missione_id)
          if (!m) return null
          const ioDiMezzo = [c.da, m.profilo_id, m.testimone_id].includes(profilo!.id)
          return (
            <div key={c.id} className="regia-caso w98-incavo">
              <p><b>{nome(c.da)} contesta {nome(m.profilo_id)}</b><span>«{c.frase}»</span></p>
              {c.stato === 'al_voto' ? <p><b>Al voto: {Object.keys(c.voti).length} voti arrivati</b></p> : (
                <div className="regia-due">
                  {!ioDiMezzo && <><button onClick={() => comanda('giudica', { contestazione: c.id, vale: true })}>Vale, tiene i punti</button>
                    <button className="pericolo" onClick={() => comanda('giudica', { contestazione: c.id, vale: false })}>Non vale, li perde</button></>}
                  <button onClick={() => comanda('al_voto', { contestazione: c.id })}>Fai votare gli altri</button>
                  {ioDiMezzo && <span className="nota">Ci sei di mezzo tu: decidono gli altri.</span>}
                </div>
              )}
              <p>{m.titolo}. {m.testo} Riuscita quando: {m.riuscita} {m.testimone_id && `Testimone: ${nome(m.testimone_id)}.`}</p>
              {g.accuse.filter((a) => a.missione_id === m.id).map((a) => <p key={a.id}>{nome(a.da)} aveva scritto: «{a.frase}» ({a.stato === 'giusta' ? 'ammesso' : 'negato'})</p>)}
            </div>
          )
        })}
        </div>
      </Gruppo>
      </div>
      <Gruppo titolo="Persona per persona" spiega="Tocca un nome per cambiare testimone, dare una missione nuova, correggere o rimborsare.">
        <ul className="regia-chi">
          {persone.map((p) => {
            const segrete = segreteDi(p.id)
            const fatte = svelateDi(p.id)
            const riuscite = fatte.filter((m) => m.stato === 'riuscita' && m.valida).length
            const sgamate = fatte.filter((m) => m.stato === 'bruciata').length
            const aspetta = segrete.some((m) => m.stato === 'da_confermare' || m.accuse_in_attesa.length)
            return (
              <li key={p.id}><button onClick={() => setScelto(p.id)}><Luce di={aspetta ? 'giallo' : segrete.length ? 'verde' : 'spenta'} /><b>{p.nome}</b>
                <span>{segrete.map(comeSta).join('; ') || 'Nessuna missione in corso'}</span>
                <small>{[riuscite && `${riuscite} ${riuscite === 1 ? 'riuscita' : 'riuscite'}`, sgamate && `${sgamate} ${sgamate === 1 ? 'sgamata' : 'sgamate'}`].filter(Boolean).join(', ')}</small></button></li>
            )
          })}
        </ul>
      </Gruppo>
    </>
  )
}
