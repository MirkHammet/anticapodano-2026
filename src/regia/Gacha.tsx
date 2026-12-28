import { useState } from 'react'
import { chiama, useDiretta } from '../comune/diretta'
import { oraItaliana } from '../comune/orologio'
import { usePersone } from '../comune/persone'
import { useSerata } from '../comune/serata'
import { supabase } from '../comune/supabase'
import { useGadget } from '../moduli/gadget/motore'
import { Conferma } from './Conferma'
import { Attendi, Errore, Gruppo } from './Pezzi'

const AUTOMATICI = { squizz: 'Chi vince l\'anno allo Squizz', houston: 'Il migliore dell\'anno nei prezzi', missioni: 'La prima missione riuscita' }

/** Coda dei gacha vinti, regali a mano e correzioni. Le copie sono quelle stampate: non si toccano. Cosa c'è dentro lo decide sempre il caso. */
export function Gacha() {
  const g = useGadget()
  const { serata } = useSerata()
  const { persone, nome } = usePersone()
  const [chi, setChi] = useState<string[]>([])
  const [motivo, setMotivo] = useState('')
  const [quante, setQuante] = useState(6)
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
  const reduci = [...new Set(stato.antinatale.map((x) => x.di))].sort().map((di) => ({ di, a: stato.antinatale.find((x) => x.di === di)?.profilo_id ?? '', quanti: stato.antinatale.filter((x) => x.di === di).length }))
  const soli = reduci.filter((r) => !r.a).length
  return (
    <>
      <Errore testo={errore} />
      <Gruppo largo titolo={`Da consegnare: ${coda.length}`} spiega="Qui arrivano tutti i gacha vinti nei giochi. Restano in coda, e la TV lo ricorda, finché non premi Consegna: solo allora arrivano sul telefono di chi li ha vinti.">
        {coda.length === 0 ? <p>Nessun gacha in coda.</p> : (
          <ul className="regia-lista">
            {coda.map((p) => (
              <li key={p.id}><b>{nome(p.profilo_id)}</b><span className="cresce">{p.motivo}, alle {oraItaliana(Date.parse(p.vinta_il))}</span>
                <button className="w98-principale" onClick={() => comanda('consegna', { ids: [p.id] })}>Consegna</button>
                <Conferma testo="Scarta" domanda="Non lo riceve più?" fai={() => comanda('togli', { pallina: p.id })} /></li>
            ))}
          </ul>
        )}
        {coda.length > 1 && <Conferma testo={`Consegna tutti e ${coda.length}`} domanda="Partono tutti insieme?" fai={() => comanda('consegna', { ids: coda.map((p) => p.id) })} />}
      </Gruppo>

      <Gruppo titolo="Regala un gacha" spiega="Scegli una o più persone. Il numero è quanti ne hanno vinti stasera. I regali arrivano subito, senza passare dalla coda.">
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

      <Gruppo titolo="Premi dell'anno e del podio" spiega="Mettono in coda un gacha per chi ha vinto l'anno e per i primi tre della classifica generale, se hanno più di zero punti. Se un premio c'è già, non raddoppia.">
        <div className="scelte">
          {!!serata?.anno && serata.anno > 1989 && <button onClick={() => premia('anno')}>Premia i vincitori del {serata.anno}</button>}
          <Conferma testo="Premia il podio" domanda="Un gacha ai primi tre?" fai={() => premia('podio')} />
        </div>
        {fatto && <p role="status"><b>{fatto}</b></p>}
        <p>Vanno in coda da soli:</p>
        {Object.entries(AUTOMATICI).map(([gioco, testo]) => (
          <label className="spunta" key={gioco}>
            <input type="checkbox" checked={stato.automatici.includes(gioco)} onChange={(e) => comanda('automatico', { gioco, attivo: e.target.checked })} />{testo}
          </label>
        ))}
        <p className="nota">Ruota e asta mettono in coda sempre.</p>
      </Gruppo>

      <Gruppo largo titolo={`Consegnati: ${stasera.length}. Restano ${totale - stasera.length - coda.length} su ${totale} da vincere`} spiega="Dal più recente. Puoi passarlo a un altro o toglierlo: in quel caso il pezzo torna nella macchina.">
        <ul className="regia-lista">
          {[...stasera].reverse().slice(0, quante).map((p) => (
            <li key={p.id}><span className="cresce">{g.pezzo(p.id)}: {p.motivo}</span>
              <select value={p.profilo_id} aria-label={`Di chi è: ${g.pezzo(p.id)}`} onChange={(e) => comanda('sposta', { pallina: p.id, a: e.target.value })}>
                {persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
              <Conferma testo="Togli" domanda={`Lo tolgo a ${nome(p.profilo_id)}?`} fai={() => comanda('togli', { pallina: p.id })} /></li>
          ))}
          {!stasera.length && <li>Ancora nessuno.</li>}
        </ul>
        <div className="scelte">
          {stasera.length > quante && <button onClick={() => setQuante(quante + 20)}>Altri gacha</button>}
          <Conferma className="pericolo" testo="Azzera i gacha" domanda={`Tornano tutti in palio, anche i ${stasera.filter((p) => p.aperta_il).length} aperti?`} fai={() => comanda('azzera')} />
        </div>
      </Gruppo>

      {reduci.length > 0 && (
        <details className="gruppo-chiuso largo">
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
    </>
  )
}
