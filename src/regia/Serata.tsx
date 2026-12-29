import { useState } from 'react'
import { adesso, cifre, mancano, useAdesso } from '../comune/orologio'
import { MEZZANOTTE } from '../comune/config'
import type { Serata } from '../comune/tipi'
import { Icona } from '../comune/win98/Win98'
import { MODULI, trovaModulo } from '../moduli/elenco'
import type { Comando } from './comando'
import { Gruppo } from './Pezzi'

export type Parte = { serata: Serata; comanda: Comando }

export const ICONE_MODULI: Record<string, string> = { attesa: 'orologio', anni: 'tv', squizz: 'punto', icone: 'spada', rota: 'ruota', asta: 'martello', fotten: 'pad', missioni: 'busta', tombola: 'tombola', classifica: 'coppa' }

/** Cosa sta succedendo: lo stesso modulo va in TV e su tutti i telefoni. `apri` porta ai comandi del gioco, se ne ha. */
export function InOnda({ serata, comanda, grandi, apri }: Parte & { grandi?: boolean; apri?: () => void }) {
  const modulo = trovaModulo(serata.modulo)
  return (
    <Gruppo titolo="Manda in onda" className="regia-onde" spiega="Un tocco cambia quello che si vede in TV e su tutti i telefoni. Ogni gioco riprende da dove l'avevi lasciato. Per farlo partire davvero usa la sua scheda, a sinistra.">
      <div className="regia-moduli">
        {MODULI.map((m) => (
          <button key={m.id} aria-pressed={m.id === serata.modulo} onClick={() => comanda({ modulo: m.id })}><Icona nome={ICONE_MODULI[m.id]} lato={grandi ? 64 : 32} />{m.nome}</button>
        ))}
      </div>
      {apri && <button className="w98-principale" onClick={apri}>Apri i comandi: {modulo.nome}</button>}
    </Gruppo>
  )
}

const ANNI = Array.from({ length: 12 }, (_, i) => 1989 + i)

export function Anno({ serata, comanda }: Parte) {
  return (
    <Gruppo titolo="Anno in corso" className="regia-anno" spiega="L'anno che state ripercorrendo. Lo seguono musica, Squizz, icone e L'anno in TV. Toccalo di nuovo per toglierlo.">
      <b className="regia-annone">{serata.anno ?? 'Nessuno'}</b>
      <div className="regia-anni">
        {ANNI.map((a) => (
          <button key={a} aria-pressed={a === serata.anno} onClick={() => comanda({ anno: a === serata.anno ? null : a })}>{a}</button>
        ))}
      </div>
    </Gruppo>
  )
}

const PRONTI = ['A TAVOLA!', 'TUTTI ALLA TV', 'PAUSA SIGARETTA']

export function Annuncio({ serata, comanda }: Parte) {
  const [testo, setTesto] = useState('')
  const ora = useAdesso(1000)
  const inCorso = serata.annuncio && serata.annuncio_scade_il && Date.parse(serata.annuncio_scade_il) > ora
  const manda = (t: string) => comanda({ annuncio: t, annuncio_scade_il: new Date(adesso() + 60_000).toISOString() })
  return (
    <Gruppo titolo="Annuncio in TV" className="regia-annuncio" spiega="Resta in TV un minuto, poi sparisce da solo. Durante i giochi prende solo una riga in basso.">
      <div className="regia-pronti">
        {PRONTI.map((t) => <button key={t} aria-pressed={!!inCorso && serata.annuncio === t} onClick={() => manda(t)}>{t}</button>)}
      </div>
      <form className="riga" onSubmit={(e) => { e.preventDefault(); if (testo.trim()) manda(testo.trim()); setTesto('') }}>
        <input value={testo} onChange={(e) => setTesto(e.target.value)} maxLength={80} placeholder="Scrivilo tu" aria-label="Testo dell'annuncio" />
        <button className="w98-principale">Manda</button>
      </form>
      {inCorso && <div className="riga"><p className="cresce">In TV adesso: <b>{serata.annuncio}</b></p><button onClick={() => comanda({ annuncio: null, annuncio_scade_il: null })}>Togli</button></div>}
    </Gruppo>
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
    <Gruppo titolo="Mezzanotte" className="regia-mezzanotte" spiega="I promemoria bianchi compaiono in TV da soli, mai sopra una domanda. L'ora è quella del server, uguale per tutti.">
      <b className="regia-annone">{m.giorni ? `${m.giorni}g ` : ''}{cifre(m)}</b>
      <p>Promemoria in TV quando mancano:</p>
      <div className="regia-promemoria">
        {PROMEMORIA.map((p) => <button key={p} aria-pressed={serata.promemoria_min.includes(p)} onClick={() => cambia(p)}>{etichetta(p)}</button>)}
      </div>
      <label className="spunta">
        <input type="checkbox" checked={serata.finale_attivo} onChange={(e) => comanda({ finale_attivo: e.target.checked })} />
        L'ultimo minuto prende da solo TV e telefoni
      </label>
      {vera
        ? <button onClick={() => comanda({ mezzanotte: new Date(adesso() + 30_000).toISOString() })}>Prova: mezzanotte tra 30 secondi</button>
        : <><p className="male">Orario di prova attivo</p><button className="pericolo" onClick={() => comanda({ mezzanotte: MEZZANOTTE })}>Rimetti la mezzanotte vera</button></>}
    </Gruppo>
  )
}
