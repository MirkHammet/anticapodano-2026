import { useState } from 'react'
import { chiama, useDiretta } from '../comune/diretta'
import { oraItaliana } from '../comune/orologio'
import { usePersone } from '../comune/persone'
import { useSerata } from '../comune/serata'
import { supabase } from '../comune/supabase'
import { rimasti, useGadget, type Gacha as Macchina } from '../moduli/gadget/motore'
import { Conferma } from './Conferma'
import { Attendi, Errore, Gruppo } from './Pezzi'

const AUTOMATICI = { squizz: 'Chi vince l\'anno allo Squizz', houston: 'Il migliore dell\'anno nei prezzi (il secondo, se ha già vinto l\'anno)', missioni: 'La prima missione riuscita' }

/** Coda dei gacha vinti, regali a mano e correzioni. Le copie sono quelle stampate: non si toccano. Cosa c'è dentro lo decide sempre il caso. */
export function Gacha() {
  const g = useGadget()
  const { serata } = useSerata()
  const { persone, nome } = usePersone()
  const [chi, setChi] = useState<string[]>([])
  const [motivo, setMotivo] = useState('')
  const [quante, setQuante] = useState(6)
  const [di, setDi] = useState('')
  const [resti, setResti] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [fatto, setFatto] = useState<string | null>(null)
  const [stato, ricaricaStato] = useDiretta(['gacha_stato'], async () => {
    const [s, a] = await Promise.all([
      supabase.from('gacha_stato').select('automatici').eq('id', 1).maybeSingle(),
      supabase.from('antinatale_gacha').select('di, profilo_id'),
    ])
    if (!s.data || !a.data) return null
    return { automatici: s.data.automatici as string[], antinatale: a.data as { di: string; profilo_id: string | null }[] }
  }, 10_000)
  if (!g || !stato) return <Attendi />
  if (!g.gadget.length) return <p>I gacha non sono ancora stati caricati.</p>
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    const e = await chiama('gacha_regia', { azione, valori })
    setErrore(e)
    g.ricarica(); ricaricaStato()
    return !e
  }
  const { coda } = g
  // Se non c'è nessuno da premiare il server non fa niente: qui lo si dice, se no sembra un tasto rotto.
  const premia = async (azione: 'anno' | 'podio') => {
    setFatto(null)
    const anno = serata?.anno
    if (!(await comanda(azione, azione === 'anno' ? { anno } : {}))) return
    const q = supabase.from('palline').select('id, profilo_id, consegnata_il').order('id')
    const { data } = await (azione === 'podio' ? q.eq('gioco', 'podio') : q.in('gioco', ['squizz', 'houston']).eq('riferimento', `anno:${anno}`))
    if (!data) return
    if (!data.length) return setErrore(azione === 'podio' ? 'Nessuno ha più di zero punti: il podio è ancora vuoto.' : `Nessuno ha ancora fatto punti con le domande del ${anno}.`)
    const inCoda = data.filter((p) => !p.consegnata_il).map((p) => nome(p.profilo_id))
    setFatto(inCoda.length ? `In coda per ${inCoda.join(', ')}. Ora premi Consegna.` : 'Già consegnati.')
  }
  const totale = g.gadget.reduce((s, x) => s + x.copie + x.copie_oro, 0)
  const stasera = g.palline.filter((p) => p.gioco !== 'antinatale')
  const suoi = stasera.filter((p) => !di || p.profilo_id === di)
  const reduci = [...new Set(stato.antinatale.map((x) => x.di))].sort().map((di) => ({ di, a: stato.antinatale.find((x) => x.di === di)?.profilo_id ?? '', quanti: stato.antinatale.filter((x) => x.di === di).length }))
  const soli = reduci.filter((r) => !r.a).length
  if (resti) return (
    <>
      <Errore testo={errore} />
      <div className="riga largo"><button onClick={() => setResti(false)}>Torna ai gacha</button><span className="cresce" />
        <Conferma className="pericolo" testo="Azzera i gacha" domanda={`Tornano tutti in palio, anche i ${stasera.filter((p) => p.aperta_il).length} aperti?`} fai={() => comanda('azzera')} /></div>
      <Rimasti g={g} />
    </>
  )
  return (
    <>
      <Errore testo={errore} />
      <div className="regia-colonna">
      <Gruppo className={coda.length ? 'riempie' : ''} titolo={`Da consegnare: ${coda.length}`} spiega="Arrivano sul telefono solo quando premi Consegna.">
        {coda.length === 0 ? <p>Nessun gacha in coda.</p> : (
          <ul className="regia-lista scorre">
            {coda.map((p) => (
              <li key={p.id}><span className="cresce"><b>{nome(p.profilo_id)}</b><small>{p.motivo}, alle {oraItaliana(Date.parse(p.vinta_il))}</small></span>
                <button className="w98-principale" onClick={() => comanda('consegna', { ids: [p.id] })}>Consegna</button>
                <Conferma testo="Scarta" domanda="Non lo riceve più?" fai={() => comanda('togli', { pallina: p.id })} /></li>
            ))}
          </ul>
        )}
        {coda.length > 1 && <Conferma testo={`Consegna tutti e ${coda.length}`} domanda="Partono tutti insieme?" fai={() => comanda('consegna', { ids: coda.map((p) => p.id) })} />}
      </Gruppo>

      <Gruppo titolo="Regala un gacha" spiega="Il numero è quanti ne ha già. Arrivano subito, senza coda.">
        <div className="regia-persone">
          {persone.map((p) => {
            const preso = chi.includes(p.id)
            return <button key={p.id} aria-pressed={preso} onClick={() => setChi(preso ? chi.filter((x) => x !== p.id) : [...chi, p.id])}><span>{p.nome}</span><span>{stasera.filter((x) => x.profilo_id === p.id).length}</span></button>
          })}
        </div>
        <div className="riga">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="Motivo, se vuoi" aria-label="Motivo del gacha" />
          <button className="w98-principale" disabled={!chi.length} onClick={async () => {
            if (await comanda('dai', { chi, motivo: motivo.trim(), richiesta: crypto.randomUUID() })) { setChi([]); setMotivo('') }
          }}>Dai il gacha</button>
        </div>
      </Gruppo>
      </div>

      <div className="regia-colonna">
      <Gruppo titolo="Premi dell'anno e del podio" spiega="Un gacha in coda a chi ha vinto l'anno o ai primi tre in classifica. Non raddoppiano.">
        <div className="scelte">
          {!!serata?.anno && serata.anno > 1989 && <button onClick={() => premia('anno')}>Premia i vincitori del {serata.anno}</button>}
          <Conferma testo="Premia il podio" domanda="Un gacha ai primi tre?" fai={() => premia('podio')} />
        </div>
        {fatto && <p role="status"><b>{fatto}</b></p>}
      </Gruppo>

      <Gruppo className="riempie" titolo={`Consegnati: ${stasera.length}. In palio ${totale - stasera.length - coda.length} su ${totale}`} spiega="Di chi sono e da dove arrivano. Puoi passarlo a un altro, o toglierlo: il pezzo torna nella macchina.">
        <ul className="regia-lista scorre">
          {[...suoi].reverse().slice(0, quante).map((p) => {
            const da = g.avutoDa(p)
            return <li key={p.id}><span className="cresce"><b>{g.pezzo(p.id)}</b><small>{p.motivo}, alle {oraItaliana(Date.parse(p.vinta_il))}{da && `. Da ${nome(da)}, in scambio`}</small></span>
              <select value={p.profilo_id} aria-label={`Di chi è: ${g.pezzo(p.id)}`} onChange={(e) => comanda('sposta', { pallina: p.id, a: e.target.value })}>
                {persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
              <Conferma testo="Togli" domanda={`Lo tolgo a ${nome(p.profilo_id)}?`} fai={() => comanda('togli', { pallina: p.id })} /></li>
          })}
          {!suoi.length && <li>Ancora nessuno.</li>}
        </ul>
        <div className="scelte">
          <select value={di} aria-label="Di chi" onChange={(e) => setDi(e.target.value)}><option value="">Di tutti</option>{persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select>
          {suoi.length > quante && <button onClick={() => setQuante(quante + 20)}>Altri gacha</button>}
          <button onClick={() => setResti(true)}>Rimasti</button>
        </div>
      </Gruppo>

      <details className="gruppo-chiuso">
        <summary>Premi che vanno in coda da soli</summary>
        {Object.entries(AUTOMATICI).map(([gioco, testo]) => (
          <label className="spunta" key={gioco}>
            <input type="checkbox" checked={stato.automatici.includes(gioco)} onChange={(e) => comanda('automatico', { gioco, attivo: e.target.checked })} />{testo}
          </label>
        ))}
        <p className="nota">Ruota, asta, tombola e prima vittoria a Fotten mettono in coda sempre.</p>
      </details>

      {reduci.length > 0 && (
        <details className="gruppo-chiuso">
          <summary>Vinti all'Antinatale{soli > 0 && `: ${soli} da collegare`}</summary>
          <p className="nota">Si collegano da soli quando qualcuno si iscrive con lo stesso nome. Se ne ha usato un altro, sceglilo qui.</p>
          <ul className="regia-lista">
            {reduci.map((r) => (
              <li key={r.di}><span className="cresce">{r.di}: {r.quanti}</span>
                <select value={r.a} aria-label={`Profilo di ${r.di}`} onChange={(e) => comanda('antinatale', { di: r.di, a: e.target.value })}>
                  <option value="" disabled>Non ancora iscritto</option>
                  {persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                </select></li>
            ))}
          </ul>
        </details>
      )}
      </div>
    </>
  )
}

/** Cosa resta nella macchina, modello per modello. Una pagina sua: le barre hanno bisogno di spazio. */
function Rimasti({ g }: { g: Macchina }) {
  const r = rimasti(g)
  return (
    <Gruppo largo className="riempie" titolo={`Rimasti: ${r.restano} su ${r.copie}`} spiega="Pezzi ancora nella macchina su quelli stampati. Prima barra i normali, seconda i foil.">
      <p>{r.chiusi === 1 ? 'Uno è già vinto ma ancora chiuso' : `${r.chiusi} sono già vinti ma ancora chiusi`}: pescano da questi.</p>
      <div className="ga-resti scorre">
        {r.serie.map((s) => (
          <section key={s.id}>
            <h4><i style={{ background: s.colore }} />{s.nome}<b>{s.restano} su {s.copie}</b></h4>
            {s.modelli.map((x) => (
              <p key={x.gadget.id}><span>{x.gadget.etichetta}</span>
                <Barra nome={x.gadget.etichetta} n={x.normali} su={x.gadget.copie} colore={s.colore} />
                <Barra nome={`${x.gadget.etichetta} foil`} n={x.foil} su={x.gadget.copie_oro} colore="#e0a000" /></p>
            ))}
          </section>
        ))}
      </div>
    </Gruppo>
  )
}

const Barra = ({ nome, n, su, colore }: { nome: string; n: number; su: number; colore: string }) => (
  <span className="ga-barra" role="img" aria-label={`${nome}: ${n} su ${su}`}><i style={{ width: `${su ? Math.max(0, n / su) * 100 : 0}%`, background: colore }} /><b>{su ? `${n} su ${su}` : 'nessuno'}</b></span>
)
