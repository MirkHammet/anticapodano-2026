import { useEffect, useState, type ReactNode } from 'react'
import { lire } from '../squizz/motore'
import { useStatistiche, type Riga } from './statistiche'

const PAGINA_MS = 9_000

type Pagina = { titolo: string; colonne: string[]; celle: (r: Riga) => ReactNode[]; ordine?: (r: Riga) => number; piena?: (r: Riga) => boolean }
const segno = (n: number) => n > 0 ? `+${n}` : String(n)
/** Una pagina si salta finché nessuno ha dati. Per un gioco nuovo (Fotten, icone) basta aggiungere una voce. */
const PAGINE: Pagina[] = [
  { titolo: 'CLASSIFICA', colonne: ['Posti', 'Ultima ora', 'Punti'],
    celle: (r) => [r.mossa === 0 ? '=' : <span className={r.mossa > 0 ? 'verde' : 'rosso'}>{segno(r.mossa)}</span>, segno(r.ultimaOra), <span className="giallo">{r.totale}</span>] },
  { titolo: 'SQUIZZ', colonne: ['Giuste', 'Volte primo', 'Di fila'], ordine: (r) => r.squizz.giuste, piena: (r) => r.squizz.risposte > 0,
    celle: (r) => [`${r.squizz.giuste} su ${r.squizz.risposte}`, r.squizz.primo, r.squizz.serie] },
  { titolo: 'OGAY, IL PREZZO È HOUSTON', colonne: ['Presi', 'Podi', 'Errore medio'], ordine: (r) => r.houston.podi, piena: (r) => r.houston.errore !== null,
    celle: (r) => [r.houston.indovinati, r.houston.podi, r.houston.errore === null ? '-' : `${Math.round(r.houston.errore)}%`] },
  { titolo: 'MISSIONI SEGRETE', colonne: ['Riuscite', 'Sgamate', 'A vuoto'], ordine: (r) => r.missioni.riuscite * 3 + r.missioni.sgamate * 2 - r.missioni.vuoto,
    piena: (r) => r.missioni.riuscite + r.missioni.sgamate + r.missioni.vuoto > 0, celle: (r) => [r.missioni.riuscite, r.missioni.sgamate, r.missioni.vuoto] },
  { titolo: 'BUCIO DE CULO E LIRE', colonne: ['Giri', 'Punti', 'Dalla Ruota', 'In tasca'], ordine: (r) => r.rota.lire, piena: (r) => r.rota.giri > 0,
    celle: (r) => [r.rota.giri, segno(r.rota.punti), `${segno(r.rota.vinte / 1000)} mila`, lire(r.rota.lire)] },
  { titolo: 'GACHA', colonne: ['Modelli', 'Pezzi', 'Foil'], ordine: (r) => r.gadget.modelli * 100 + r.gadget.pezzi, piena: (r) => r.gadget.pezzi > 0,
    celle: (r) => [r.gadget.modelli, r.gadget.pezzi, r.gadget.oro] },
  { titolo: 'PRIMATI', colonne: ['', ''], piena: (r) => r.primato !== null, celle: (r) => r.primato ? [<span className="giallo">{r.primato.titolo}</span>, r.primato.dice] : ['Ancora niente', ''] },
]

export default function Tv() {
  const righe = useStatistiche()
  const [giro, setGiro] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setGiro((g) => g + 1), PAGINA_MS)
    return () => clearInterval(t)
  }, [])
  if (!righe) return <p className="ciano">Attendere, prego...</p>
  const pagine = PAGINE.filter((p) => !p.piena || righe.some(p.piena))
  const n = giro % pagine.length
  const { titolo, colonne, celle, ordine } = pagine[n]
  const inOrdine = ordine ? [...righe].sort((a, b) => ordine(b) - ordine(a)) : righe
  return (
    <section className="classifica-tv">
      <h2 className="fascia"><span>{titolo}</span><span>{pagine.length > 1 ? `${n + 1}/${pagine.length}` : ''}</span></h2>
      <table>
        <thead><tr>{titolo === 'CLASSIFICA' && <th />}<th />{colonne.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>
          {inOrdine.map((r) => (
            <tr key={r.id}>{titolo === 'CLASSIFICA' && <td className="verde">{r.posto}</td>}<td className="nome">{r.nome}</td>{celle(r).map((c, i) => <td key={i}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
