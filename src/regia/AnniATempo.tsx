import { useState } from 'react'
import { ANNI, ricaricaAnni, scattoAnno, useAnniATempo } from '../comune/anniATempo'
import { chiama } from '../comune/diretta'
import { oraItaliana } from '../comune/orologio'
import type { Serata } from '../comune/tipi'
import { Icona } from '../comune/win98/Win98'
import type { Comando } from './comando'
import { Conferma } from './Conferma'
import { Errore, Gruppo } from './Pezzi'

/** Un comando per volta: in quel momento cambia tutto ciò che è in onda. */
function useAnnoRegia() {
  const [errore, setErrore] = useState<string | null>(null)
  const [occupato, setOccupato] = useState(false)
  const fai = async (azione: 'conferma' | 'fatto', valori: Record<string, unknown>) => {
    setOccupato(true)
    setErrore(await chiama('anno_regia', { azione, valori }))
    ricaricaAnni()
    setOccupato(false)
  }
  return { errore, occupato, fai }
}

/** Sempre il primo in coda. Chiede conferma: cambia anno e manda in onda la sua catena, qualunque cosa ci sia adesso. */
const Via = ({ anno, fai }: { anno: number; fai: ReturnType<typeof useAnnoRegia>['fai'] }) => (
  <Conferma key={anno} className="w98-principale" testo={`Via al ${anno}`} domanda={`Parte il ${anno}, al posto di ciò che è in onda?`} fai={() => fai('conferma', { anno })} />
)

/** Striscia "È ora del 1991" con la coda, in regia e nella mini regia. `dopo` la chiude fino allo scatto dell'anno seguente. */
export function AnnoInArrivo({ coda, dopo }: { coda: number[]; dopo?: () => void }) {
  const { errore, occupato, fai } = useAnnoRegia()
  if (!coda.length) return null
  return (
    <aside className="regia-coda" role="status">
      <Icona nome="calendario" />
      <p><b>È ora del {coda.at(-1)}</b><span>{errore ?? (coda.length > 1 ? `In coda: ${coda.join(', ')}` : 'L\'anno cambia quando dai il via')}</span></p>
      {!occupato && <Via anno={coda[0]} fai={fai} />}
      {dopo && <button onClick={dopo}>Dopo</button>}
    </aside>
  )
}

/** Partenze possibili: ogni quarto d'ora dalle 12. */
const PARTENZE = Array.from({ length: 48 }, (_, i) => 12 * 60 + i * 15)
const minuti = (ora: string) => { const [h, m] = ora.split(':').map(Number); return h * 60 + m }
const scrivi = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** Ora di partenza, acceso o spento, e a che punto è ogni anno. */
export function AnniATempo({ serata, comanda }: { serata: Serata; comanda: Comando }) {
  const a = useAnniATempo()
  const { errore, occupato, fai } = useAnnoRegia()
  const parte = minuti(oraItaliana(Date.parse(serata.anni_da)))
  const coda = a?.coda ?? []
  return (
    <Gruppo largo titolo="Un anno ogni mezz'ora" className="regia-a-tempo" spiega="Dall'ora scelta, ogni mezz'ora TV e regia dicono che è ora dell'anno dopo. L'anno cambia solo quando dai il via. Tocca un anno per toglierlo dalla coda, o per rimettercelo.">
      <Errore testo={errore} />
      <div className="riga">
        <button aria-pressed={serata.anni_a_tempo} onClick={() => comanda({ anni_a_tempo: true })}>Acceso</button>
        <button aria-pressed={!serata.anni_a_tempo} onClick={() => comanda({ anni_a_tempo: false })}>Spento</button>
        {serata.anni_a_tempo && <>
          <label className="fianco">Il 1989 alle
            <select value={parte} onChange={(e) => comanda({ anni_da: new Date(Date.parse(serata.anni_da) + (+e.target.value - parte) * 60_000).toISOString() })}>
              {[...new Set([...PARTENZE, parte])].sort((x, y) => x - y).map((m) => <option key={m} value={m}>{scrivi(m)}</option>)}
            </select>
          </label>
          <p className="cresce">{coda.length ? <>In coda: <b>{coda.join(', ')}</b></> : 'Nessun anno in coda'}</p>
          {coda.length > 0 && !occupato && <Via anno={coda[0]} fai={fai} />}
        </>}
      </div>
      {serata.anni_a_tempo && <div className="regia-scatti">
        {ANNI.map((anno) => {
          const fatto = !!a?.fatti.includes(anno), inCoda = coda.includes(anno)
          return <button key={anno} disabled={!a || occupato} aria-pressed={fatto} className={inCoda ? 'in-coda' : ''} onClick={() => fai('fatto', { anno, si: !fatto })}>{anno}<small>{fatto ? 'fatto' : inCoda ? 'in coda' : oraItaliana(scattoAnno(serata, anno))}</small></button>
        })}
      </div>}
    </Gruppo>
  )
}
