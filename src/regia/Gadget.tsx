import { useState } from 'react'
import { chiama, useDiretta } from '../comune/diretta'
import { usePersone } from '../comune/persone'
import { useSerata } from '../comune/serata'
import { supabase } from '../comune/supabase'
import { useGadget } from '../moduli/gadget/motore'
import { Conferma } from './Conferma'

const AUTOMATICI = { squizz: 'Chi vince l\'anno allo Squizz', houston: 'Il migliore dell\'anno nei prezzi', missioni: 'La prima missione riuscita' }

/** Gacha dati a mano, premi automatici e correzioni. Le copie sono quelle stampate: non si toccano. Cosa c'è dentro lo decide sempre il caso. */
export function Gadget() {
  const g = useGadget()
  const { serata } = useSerata()
  const { persone, nome } = usePersone()
  const [chi, setChi] = useState<string[]>([])
  const [motivo, setMotivo] = useState('')
  const [quante, setQuante] = useState(6)
  const [errore, setErrore] = useState<string | null>(null)
  const [stato, ricaricaStato] = useDiretta(['gacha_stato'], async () => {
    const [s, a] = await Promise.all([
      supabase.from('gacha_stato').select('automatici').eq('id', 1).maybeSingle(),
      supabase.from('antinatale_gacha').select('di, profilo_id'),
    ])
    if (!s.data || !a.data) return null
    return { automatici: s.data.automatici as string[], antinatale: a.data as { di: string; profilo_id: string | null }[] }
  }, 10_000)
  if (!g?.gadget.length || !stato) return null
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    const e = await chiama('gacha_regia', { azione, valori })
    setErrore(e)
    g.ricarica(); ricaricaStato()
    return !e
  }
  const totale = g.gadget.reduce((s, x) => s + x.copie + x.copie_oro, 0)
  const stasera = g.palline.filter((p) => p.gioco !== 'antinatale')
  const reduci = [...new Set(stato.antinatale.map((x) => x.di))].sort().map((di) => ({ di, a: stato.antinatale.find((x) => x.di === di)?.profilo_id ?? '', quanti: stato.antinatale.filter((x) => x.di === di).length }))
  const soli = reduci.filter((r) => !r.a).length
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>GACHA</span><span>{totale - stasera.length} su {totale} da vincere</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <p>Dai un gacha a:</p>
      <div className="punti-persone">
        {persone.map((p) => {
          const preso = chi.includes(p.id)
          return <button key={p.id} className={preso ? 'tasto-giallo' : ''} aria-pressed={preso}
            onClick={() => setChi(preso ? chi.filter((x) => x !== p.id) : [...chi, p.id])}><span>{p.nome}</span><span>{stasera.filter((x) => x.profilo_id === p.id).length}</span></button>
        })}
      </div>
      <div className="riga">
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="Motivo, se vuoi" aria-label="Motivo del gacha" />
        <button className="tasto-verde" disabled={!chi.length} onClick={async () => {
          if (await comanda('dai', { chi, motivo: motivo.trim(), richiesta: crypto.randomUUID() })) { setChi([]); setMotivo('') }
        }}>Dai il gacha</button>
      </div>
      <div className="scelte">
        {serata?.anno && serata.anno > 1989 && <button onClick={() => comanda('anno', { anno: serata.anno })}>Premia i vincitori del {serata.anno}</button>}
        <Conferma testo="Premia il podio" domanda="Un gacha ai primi tre?" fai={() => comanda('podio')} />
      </div>
      <ul className="movimenti">
        {[...stasera].reverse().slice(0, quante).map((p) => (
          <li key={p.id}><span>{g.pezzo(p.id)} · {p.motivo}</span>
            <select value={p.profilo_id} aria-label={`Di chi è: ${g.pezzo(p.id)}`} onChange={(e) => comanda('sposta', { pallina: p.id, a: e.target.value })}>
              {persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
            <Conferma className="piccolo" testo="Togli" domanda={`La tolgo a ${nome(p.profilo_id)}?`} fai={() => comanda('togli', { pallina: p.id })} /></li>
        ))}
      </ul>
      {stasera.length > quante && <button className="discreto" onClick={() => setQuante(quante + 20)}>Altri gacha</button>}
      <details>
        <summary>Premi automatici</summary>
        {Object.entries(AUTOMATICI).map(([gioco, testo]) => (
          <label className="spunta" key={gioco}>
            <input type="checkbox" checked={stato.automatici.includes(gioco)} onChange={(e) => comanda('automatico', { gioco, attivo: e.target.checked })} />{testo}
          </label>
        ))}
        <div className="scelte">
          <Conferma testo="Azzera i gacha" domanda={`Tornano tutti in palio, anche i ${stasera.filter((p) => p.aperta_il).length} aperti?`} fai={() => comanda('azzera')} />
        </div>
      </details>
      {reduci.length > 0 && <details>
        <summary>Vinti all'Antinatale{soli > 0 && `: ${soli} da collegare`}</summary>
        <p className="nota">Si collegano da soli quando qualcuno si iscrive con lo stesso nome. Se ne ha usato un altro, sceglilo qui.</p>
        <ul className="movimenti">
          {reduci.map((r) => (
            <li key={r.di}><span>{r.di}: {r.quanti}</span>
              <select value={r.a} aria-label={`Profilo di ${r.di}`} onChange={(e) => comanda('antinatale', { di: r.di, a: e.target.value })}>
                <option value="" disabled>Non ancora iscritto</option>
                {persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select></li>
          ))}
        </ul>
      </details>}
    </section>
  )
}
