import { useState } from 'react'
import { adesso, cifre, mancano, useAdesso } from '../comune/orologio'
import { MEZZANOTTE } from '../comune/config'
import type { Serata } from '../comune/tipi'
import { MODULI } from '../moduli/elenco'
import type { Comando } from './comando'

export type Parte = { serata: Serata; comanda: Comando }

/** Cosa sta succedendo: lo stesso modulo va in TV e su tutti i telefoni. */
export function InOnda({ serata, comanda }: Parte) {
  return (
    <section className="riquadro">
      <h2 className="fascia">COSA FACCIAMO</h2>
      <div className="scelte">
        {MODULI.map((m) => (
          <button key={m.id} className={m.id === serata.modulo ? 'tasto-giallo' : ''} aria-pressed={m.id === serata.modulo}
            onClick={() => comanda({ modulo: m.id })}>{m.nome}</button>
        ))}
      </div>
    </section>
  )
}

const ANNI = Array.from({ length: 12 }, (_, i) => 1989 + i)

export function Anno({ serata, comanda }: Parte) {
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>ANNO IN CORSO</span><span>{serata.anno ?? 'nessuno'}</span></h2>
      <div className="scelte">
        {ANNI.map((a) => (
          <button key={a} className={a === serata.anno ? 'tasto-giallo' : ''} aria-pressed={a === serata.anno}
            onClick={() => comanda({ anno: a === serata.anno ? null : a })}>{a}</button>
        ))}
      </div>
    </section>
  )
}

export function Annuncio({ serata, comanda }: Parte) {
  const [testo, setTesto] = useState('')
  const ora = useAdesso(1000)
  const inCorso = serata.annuncio && serata.annuncio_scade_il && Date.parse(serata.annuncio_scade_il) > ora
  const manda = (t: string) => comanda({ annuncio: t, annuncio_scade_il: new Date(adesso() + 60_000).toISOString() })
  return (
    <section className="riquadro">
      <h2 className="fascia">ANNUNCIO IN TV</h2>
      <form className="riga" onSubmit={(e) => { e.preventDefault(); if (testo.trim()) manda(testo.trim()); setTesto('') }}>
        <input value={testo} onChange={(e) => setTesto(e.target.value)} maxLength={80} placeholder="Resta un minuto" aria-label="Testo dell'annuncio" />
        <button className="tasto-verde">Manda</button>
      </form>
      <div className="scelte">
        {['A TAVOLA!', 'TUTTI ALLA TV', 'PAUSA SIGARETTA'].map((t) => <button key={t} onClick={() => manda(t)}>{t}</button>)}
      </div>
      {inCorso && <p>In TV: <span className="giallo">{serata.annuncio}</span> <button className="piccolo" onClick={() => comanda({ annuncio: null, annuncio_scade_il: null })}>Togli</button></p>}
    </section>
  )
}

const PROMEMORIA = [240, 180, 120, 90, 60, 30, 10, 5]
const etichetta = (m: number) => (m % 60 === 0 ? `${m / 60} h` : m > 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m} min`)

export function Mezzanotte({ serata, comanda }: Parte) {
  const ora = useAdesso()
  const m = mancano(serata.mezzanotte, ora)
  const vera = Date.parse(serata.mezzanotte) === Date.parse(MEZZANOTTE)
  const cambia = (minuti: number) => comanda({
    promemoria_min: serata.promemoria_min.includes(minuti)
      ? serata.promemoria_min.filter((x) => x !== minuti)
      : [...serata.promemoria_min, minuti].sort((a, b) => b - a),
  })
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>MEZZANOTTE</span><span>{m.giorni ? `${m.giorni}g ` : ''}{cifre(m)}</span></h2>
      <p>Promemoria in TV, quando mancano:</p>
      <div className="scelte">
        {PROMEMORIA.map((p) => {
          const acceso = serata.promemoria_min.includes(p)
          return <button key={p} className={acceso ? 'tasto-giallo' : ''} aria-pressed={acceso} onClick={() => cambia(p)}>{etichetta(p)}</button>
        })}
      </div>
      <label className="spunta">
        <input type="checkbox" checked={serata.finale_attivo} onChange={(e) => comanda({ finale_attivo: e.target.checked })} />
        L'ultimo minuto prende da solo TV e telefoni
      </label>
      {vera
        ? <button onClick={() => comanda({ mezzanotte: new Date(adesso() + 30_000).toISOString() })}>Prova: mezzanotte tra 30 secondi</button>
        : <><p className="rosso">Orario di prova attivo</p><button className="tasto-rosso" onClick={() => comanda({ mezzanotte: MEZZANOTTE })}>Rimetti la mezzanotte vera</button></>}
    </section>
  )
}
