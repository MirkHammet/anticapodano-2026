import { useState } from 'react'
import { comandaScaletta, type Catena } from '../comune/scaletta'
import type { Serata } from '../comune/tipi'
import { Icona } from '../comune/win98/Win98'
import { trovaModulo } from '../moduli/elenco'
import { Attendi, Errore, Gruppo } from './Pezzi'
import { ICONE_MODULI } from './Serata'

/** Ciò che può stare nella catena, nell'ordine in cui va in onda. */
const POSSIBILI = ['anni', 'squizz', 'icone', 'rota', 'asta', 'fotten', 'missioni', 'classifica']

/** La catena dell'anno: un tocco e le attività si susseguono; si interrompe, si salta e si riprende quando si vuole. */
export function Scaletta({ serata, catena: c }: { serata: Serata; catena: Catena | null }) {
  const [errore, setErrore] = useState<string | null>(null)
  if (!c) return <Gruppo largo titolo="Catena dell'anno"><Attendi /></Gruppo>
  const fai = async (azione: string, valori?: Record<string, unknown>) => setErrore(await comandaScaletta(azione, valori))
  const interrotta = !c.viva && c.anno !== null && c.anno === serata.anno && !!c.prossimo
  // Finita la catena si propone l'anno dopo; se la regia ha già scelto un altro anno, quello.
  const anno = serata.anno === null ? 1989 : c.anno === serata.anno && !c.prossimo ? (serata.anno < 2000 ? serata.anno + 1 : null) : serata.anno
  const cambia = (id: string) => fai('passi', { passi: POSSIBILI.filter((x) => (x === id) !== c.passi.includes(x)) })
  return (
    <Gruppo largo titolo={`Catena dell'anno${c.viva ? `: ${c.anno}` : ''}`} className="regia-catena" spiega="Finita un'attività parte la prossima, da sinistra a destra, solo quelle accese. Se mandi in onda altro si ferma, e poi la riprendi.">
      <Errore testo={errore} />
      <div className="regia-passi">
        {POSSIBILI.map((id) => {
          const dentro = c.passi.includes(id)
          const adesso = c.viva && c.passi[c.passo - 1] === id
          return (
            <button key={id} aria-pressed={dentro} aria-current={adesso ? 'step' : undefined} disabled={dentro && c.passi.length === 1} onClick={() => cambia(id)}><Icona nome={ICONE_MODULI[id]} />{trovaModulo(id).nome}</button>
          )
        })}
      </div>
      <div className="riga">
        {c.viva ? c.prossimo && <button className="w98-principale cresce" onClick={() => fai('avanti')}>Avanti: {c.prossimo.nome}{c.tra ? ` (${c.tra})` : ''}</button>
          : interrotta && <button className="w98-principale cresce" onClick={() => fai('riprendi')}>Riprendi il {c.anno} da: {trovaModulo(c.passi[c.passo - 1]).nome}</button>}
        {(!c.viva || !c.prossimo) && anno !== null && <button className={interrotta ? '' : 'w98-principale cresce'} onClick={() => fai('via', { anno })}>{interrotta ? 'Da capo' : `Via al ${anno}`}</button>}
        {c.viva && <button onClick={() => fai('ferma')}>Ferma la catena</button>}
        <button aria-pressed={c.da_sola} onClick={() => fai('da_sola', { si: true })}>Va da sola</button>
        <button aria-pressed={!c.da_sola} onClick={() => fai('da_sola', { si: false })}>Aspetta me</button>
      </div>
    </Gruppo>
  )
}
