import { useState } from 'react'
import { chiama, useDiretta } from '../comune/diretta'
import { usePersone } from '../comune/persone'
import { useSerata } from '../comune/serata'
import { supabase } from '../comune/supabase'
import { useGadget, type Gadget as Modello } from '../moduli/gadget/motore'
import { Conferma } from './Conferma'

const AUTOMATICI = { squizz: 'Chi vince l\'anno allo Squizz', houston: 'Il migliore dell\'anno nei prezzi', missioni: 'La prima missione riuscita' }

/** Scorta dei gadget, palline date a mano e correzioni. Cosa c'è dentro lo decide sempre il caso. */
export function Gadget() {
  const g = useGadget()
  const { serata } = useSerata()
  const { persone, nome } = usePersone()
  const [chi, setChi] = useState<string[]>([])
  const [motivo, setMotivo] = useState('')
  const [quante, setQuante] = useState(6)
  const [errore, setErrore] = useState<string | null>(null)
  const [stato, ricaricaStato] = useDiretta(['gacha_stato'], async () => {
    const { data } = await supabase.from('gacha_stato').select('automatici').eq('id', 1).maybeSingle()
    return data as { automatici: string[] } | null
  }, 10_000)
  if (!g?.gadget.length || !stato) return null
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    const e = await chiama('gacha_regia', { azione, valori })
    setErrore(e)
    g.ricarica(); ricaricaStato()
    return !e
  }
  const totale = g.gadget.reduce((s, x) => s + x.copie + x.copie_oro, 0)
  const oro = g.gadget.some((x) => x.copie_oro > 0)
  const chiuse = g.palline.filter((p) => !p.aperta_il).length
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>GADGET</span><span>{totale - g.palline.length} su {totale} da vincere</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <p>Dai una pallina a:</p>
      <div className="punti-persone">
        {persone.map((p) => {
          const preso = chi.includes(p.id)
          return <button key={p.id} className={preso ? 'tasto-giallo' : ''} aria-pressed={preso}
            onClick={() => setChi(preso ? chi.filter((x) => x !== p.id) : [...chi, p.id])}><span>{p.nome}</span><span>{g.palline.filter((x) => x.profilo_id === p.id).length}</span></button>
        })}
      </div>
      <div className="riga">
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="Motivo, se vuoi" aria-label="Motivo della pallina" />
        <button className="tasto-verde" disabled={!chi.length} onClick={async () => {
          if (await comanda('dai', { chi, motivo: motivo.trim(), richiesta: crypto.randomUUID() })) { setChi([]); setMotivo('') }
        }}>Dai la pallina</button>
      </div>
      <div className="scelte">
        {serata?.anno && serata.anno > 1989 && <button onClick={() => comanda('anno', { anno: serata.anno })}>Premia i vincitori del {serata.anno}</button>}
        <Conferma testo="Premia il podio" domanda="Una pallina ai primi tre?" fai={() => comanda('podio')} />
      </div>
      <ul className="movimenti">
        {[...g.palline].reverse().slice(0, quante).map((p) => (
          <li key={p.id}><span>{g.pezzo(p.id)} · {p.motivo}</span>
            <select value={p.profilo_id} aria-label={`Di chi è: ${g.pezzo(p.id)}`} onChange={(e) => comanda('sposta', { pallina: p.id, a: e.target.value })}>
              {persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
            <Conferma className="piccolo" testo="Togli" domanda={`La tolgo a ${nome(p.profilo_id)}?`} fai={() => comanda('togli', { pallina: p.id })} /></li>
        ))}
      </ul>
      {g.palline.length > quante && <button className="discreto" onClick={() => setQuante(quante + 20)}>Altre palline</button>}
      <details>
        <summary>Scorta e premi automatici</summary>
        {Object.entries(AUTOMATICI).map(([gioco, testo]) => (
          <label className="spunta" key={gioco}>
            <input type="checkbox" checked={stato.automatici.includes(gioco)} onChange={(e) => comanda('automatico', { gioco, attivo: e.target.checked })} />{testo}
          </label>
        ))}
        <div className="scelte">
          <button onClick={() => comanda('copie', { copie_oro: oro ? 0 : 1 })}>{oro ? 'Togli la serie oro' : 'Aggiungi la serie oro, una per modello'}</button>
          <Conferma testo="Azzera le palline" domanda={`Tornano tutte nell'urna, anche le ${g.palline.length - chiuse} aperte?`} fai={() => comanda('azzera')} />
        </div>
        <ul className="movimenti">
          {g.gadget.map((x) => <li key={x.id}><span>{x.etichetta}</span><Copie modello={x} chiave="copie" nome="copie" comanda={comanda} /><Copie modello={x} chiave="copie_oro" nome="oro" comanda={comanda} /></li>)}
        </ul>
      </details>
    </section>
  )
}

function Copie({ modello, chiave, nome, comanda }: { modello: Modello; chiave: 'copie' | 'copie_oro'; nome: string; comanda: (azione: string, valori: Record<string, unknown>) => void }) {
  const n = modello[chiave]
  const cambia = (x: number) => comanda('copie', { gadget: modello.id, [chiave]: x })
  return (
    <span className="conferma">
      <button aria-label={`${modello.etichetta}, ${nome}: una in meno`} disabled={n === 0} onClick={() => cambia(n - 1)}>-</button>
      <span>{n} {nome}</span>
      <button aria-label={`${modello.etichetta}, ${nome}: una in più`} onClick={() => cambia(n + 1)}>+</button>
    </span>
  )
}
