import type { CSSProperties } from 'react'
import type { Faccia } from '../../comune/facce'
import { LETTERE, secondiPrecisi } from './Pezzi'
import { migliaia, senzaPunti, type Esito, type Round } from './motore'

export type Persona = { profilo_id: string; nome: string }
export type Riga = Persona & { esito: Esito | null; posto: number | null }

/** Tutti, in ordine: chi ha indovinato dal più veloce, poi chi ha sbagliato, poi chi non ha risposto. Nei prezzi conta la distanza. */
export function inOrdine(round: Round, persone: Persona[]): Riga[] {
  const prezzo = round.tipo === 'prezzo'
  const giusto = Number(round.soluzione)
  const esiti = new Map((round.esiti ?? []).filter((e) => (prezzo ? e.valore !== null : e.scelta !== null)).map((e) => [e.p, e]))
  const peso = (e: Esito | null) => (!e ? [2, 0, 0] : prezzo ? [0, Math.abs(e.valore! - giusto), e.ms] : [e.ok ? 0 : 1, e.ms, 0])
  return persone.map((p) => ({ ...p, esito: esiti.get(p.profilo_id) ?? null }))
    .sort((a, b) => { const x = peso(a.esito), y = peso(b.esito); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.nome.localeCompare(b.nome) })
    .map((r, i) => ({ ...r, posto: r.esito ? i + 1 : null }))
}

/** L'avatar, o la foto finché l'avatar non c'è, o l'iniziale. */
export function Testa({ faccia, nome, ritardo }: { faccia?: Faccia; nome: string; ritardo?: number }) {
  const stile = ritardo === undefined ? undefined : ({ animationDelay: `${ritardo}s` } as CSSProperties)
  const foto = faccia?.avatar ?? faccia?.faccia
  return foto ? <img className="sq-testa" src={foto} alt={nome} title={nome} style={stile} />
    : <span className="sq-testa" title={nome} aria-label={nome} style={stile}>{nome.slice(0, 1)}</span>
}

/** La classifica di una domanda: posto, faccia, risposta, tempo, punti presi e, in TV, il totale dell'anno. */
export function Ordine({ round, righe, facce, totali, io, stretto }: {
  round: Round; righe: Riga[]; facce: Record<string, Faccia> | null; totali?: Map<string, number>; io?: string
  /** Sul telefono il prezzo scritto va sotto il nome, per non tagliare nessuno. */
  stretto?: boolean
}) {
  const prezzo = round.tipo === 'prezzo'
  const punti = !senzaPunti(round.anno) && round.tipo !== 'videogioco'
  return (
    <table className="sq-ordine">
      <thead><tr><th className="posto" /><th>Chi</th>{!(prezzo && stretto) && <th className={prezzo ? 'valore' : 'scelta'}>{prezzo ? 'Ha scritto' : ''}</th>}<th className="tempo">Tempo</th>{punti && <th className="punti">Punti</th>}{totali && punti && <th className="totale">Anno</th>}</tr></thead>
      <tbody>
        {righe.map(({ profilo_id: p, nome, esito: e, posto }) => (
          <tr key={p} ref={p === io ? (riga) => riga?.scrollIntoView({ block: 'nearest' }) : undefined} className={[!e ? 'muto' : prezzo ? '' : e.ok ? 'bene' : 'male', p === io ? 'io' : ''].join(' ')}>
            <td className="posto">{posto ?? '-'}</td>
            <td><div><Testa faccia={facce?.[p]} nome={nome} /><span>{nome}{prezzo && stretto && e && <small>{migliaia(e.valore!)}</small>}</span></div></td>
            {!(prezzo && stretto) && <td className={prezzo ? 'valore' : 'scelta'}>{!e ? '' : prezzo ? migliaia(e.valore!) : <b>{LETTERE[e.scelta! - 1].toUpperCase()}</b>}</td>}
            <td className="tempo">{e ? secondiPrecisi(e.ms) : 'niente'}</td>
            {punti && <td className="punti">{e && e.punti > 0 ? `+${e.punti}` : '0'}</td>}
            {totali && punti && <td className="totale">{totali.get(p) ?? 0}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
