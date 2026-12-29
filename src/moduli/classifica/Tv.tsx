import { useEffect, useState } from 'react'
import { Fondo, T, entro, type Tinta } from '../../comune/televideo/Teletext'
import { PaginaTv } from '../../tv/PaginaTv'
import { migliaia } from '../squizz/motore'
import { useTombola } from '../tombola/motore'
import { Riepilogo } from '../tombola/Tv'
import { useStatistiche, type Riga } from './statistiche'

const PAGINA_MS = 9_000
/** Nella pagina dei primati, ogni quanto cambia il primato spiegato in basso. */
const SPIEGA_MS = 3_000

type Cella = [string | number, Tinta]
/** `fine`: colonna (su 40) dove finiscono titolo e valori, allineati a destra. */
type Colonna = { fine: number; titolo: string; cella: (r: Riga) => Cella }
type Pagina = {
  titolo: string
  colonne: Colonna[]
  /** Lettere per il nome, prima della prima colonna. */
  nome: number
  ordine?: (r: Riga) => number
  piena?: (r: Riga) => boolean
  /** Riga in basso, per chi si chiede cosa vuol dire. */
  nota: string
}
const segno = (n: number) => n > 0 ? `+${n}` : String(n)
const verso = (n: number): Tinta => n > 0 ? 'verde' : n < 0 ? 'rosso' : 'bianco'
/** Disegnata dal suo modulo: salta finché non è successo niente. */
const TOMBOLA: Pagina = { titolo: 'TOMBOLA SEGRETA', nome: 10, colonne: [], nota: '' }
/** Una pagina si salta finché nessuno ha dati. Per un gioco nuovo basta aggiungere una voce. */
const PAGINE: Pagina[] = [
  { titolo: 'CLASSIFICA', nome: 16, nota: 'Posti e punti dell\'ultima ora', colonne: [
    { fine: 26, titolo: 'Posti', cella: (r) => [r.mossa === 0 ? '=' : segno(r.mossa), r.mossa === 0 ? 'ciano' : verso(r.mossa)] },
    { fine: 32, titolo: 'Ora', cella: (r) => [segno(r.ultimaOra), 'ciano'] },
    { fine: 39, titolo: 'Punti', cella: (r) => [r.totale, 'giallo'] }] },
  { titolo: 'SQUIZZ', nome: 14, ordine: (r) => r.squizz.giuste, piena: (r) => r.squizz.risposte > 0, nota: 'Primo: il più veloce a farla', colonne: [
    { fine: 27, titolo: 'Giuste', cella: (r) => [`${r.squizz.giuste}/${r.squizz.risposte}`, 'giallo'] },
    { fine: 33, titolo: 'Primo', cella: (r) => [r.squizz.primo, 'ciano'] },
    { fine: 39, titolo: 'Fila', cella: (r) => [r.squizz.serie, 'verde'] }] },
  { titolo: 'OGAY, IL PREZZO È HOUSTON', nome: 13, ordine: (r) => r.houston.podi, piena: (r) => r.houston.errore !== null, nota: 'Podi: tra i 3 più vicini', colonne: [
    { fine: 23, titolo: 'Presi', cella: (r) => [r.houston.indovinati, 'giallo'] },
    { fine: 28, titolo: 'Podi', cella: (r) => [r.houston.podi, 'ciano'] },
    { fine: 39, titolo: 'Sbaglia di', cella: ({ houston: { errore: e } }) => [e === null ? '-' : `${Math.round(e)}%`, e === null ? 'bianco' : e < 30 ? 'verde' : e < 100 ? 'bianco' : 'rosso'] }] },
  { titolo: 'MISSIONI SEGRETE', nome: 13, ordine: (r) => r.missioni.riuscite * 3 + r.missioni.sgamate * 2 - r.missioni.vuoto,
    piena: (r) => r.missioni.riuscite + r.missioni.sgamate + r.missioni.vuoto > 0, nota: 'A vuoto: sgamate sbagliate', colonne: [
      { fine: 23, titolo: 'Fatte', cella: (r) => [r.missioni.riuscite, 'giallo'] },
      { fine: 31, titolo: 'Sgamate', cella: (r) => [r.missioni.sgamate, 'verde'] },
      { fine: 39, titolo: 'A vuoto', cella: (r) => [r.missioni.vuoto, r.missioni.vuoto ? 'rosso' : 'bianco'] }] },
  { titolo: 'RUOTA DEL BUCIO DE CULO', nome: 13, ordine: (r) => r.rota.lire, piena: (r) => r.rota.giri > 0, nota: 'Lire: quelle in tasca adesso', colonne: [
    { fine: 22, titolo: 'Giri', cella: (r) => [r.rota.giri, 'ciano'] },
    { fine: 28, titolo: 'Punti', cella: (r) => [segno(r.rota.punti), verso(r.rota.punti)] },
    { fine: 39, titolo: 'Lire', cella: (r) => [migliaia(Math.abs(r.rota.lire)), r.rota.lire < 0 ? 'rosso' : 'verde'] }] },
  { titolo: 'TORNEO DI FOTTEN', nome: 14, ordine: (r) => r.fotten.vinti * 100 + r.fotten.round, piena: (r) => r.fotten.giocati > 0, nota: 'Fila: vittorie consecutive', colonne: [
    { fine: 27, titolo: 'Vinti', cella: (r) => [`${r.fotten.vinti}/${r.fotten.giocati}`, 'giallo'] },
    { fine: 33, titolo: 'Round', cella: (r) => [segno(r.fotten.round), verso(r.fotten.round)] },
    { fine: 39, titolo: 'Fila', cella: (r) => [r.fotten.fila, 'verde'] }] },
  { titolo: 'GACHA', nome: 14, ordine: (r) => r.gadget.modelli * 100 + r.gadget.pezzi, piena: (r) => r.gadget.pezzi > 0, nota: 'Solo quelli usciti stasera', colonne: [
    { fine: 27, titolo: 'Modelli', cella: (r) => [r.gadget.modelli, 'giallo'] },
    { fine: 33, titolo: 'Pezzi', cella: (r) => [r.gadget.pezzi, 'ciano'] },
    { fine: 39, titolo: 'Foil', cella: (r) => [r.gadget.oro, r.gadget.oro ? 'magenta' : 'bianco'] }] },
  TOMBOLA,
  { titolo: 'PRIMATI DELLA SERATA', nome: 11, piena: (r) => r.primato !== null, colonne: [], nota: 'Si aggiornano da soli' },
]
const COLORI_PRIMATI: Tinta[] = ['giallo', 'ciano', 'verde', 'magenta']

export default function Tv() {
  const righe = useStatistiche()
  const [tombola] = useTombola()
  const [giro, setGiro] = useState(0)
  const [spiega, setSpiega] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setGiro((g) => g + 1), PAGINA_MS)
    const s = window.setInterval(() => setSpiega((g) => g + 1), SPIEGA_MS)
    return () => { clearInterval(t); clearInterval(s) }
  }, [])
  if (!righe) return <PaginaTv pagina={200}><T r={11} centro tinta="ciano" doppia>Attendere, prego...</T></PaginaTv>
  const pagine = PAGINE.filter((p) => p === TOMBOLA ? !!tombola?.chiamate.length : !p.piena || righe.some(p.piena))
  const n = giro % pagine.length
  if (pagine[n] === TOMBOLA) return <Riepilogo t={tombola!} pagina={200} conto={`${n + 1}/${pagine.length}`} />
  const { titolo, colonne, ordine, nome, nota } = pagine[n]
  const primati = colonne.length === 0
  const inOrdine = (ordine ? [...righe].sort((a, b) => ordine(b) - ordine(a)) : righe).slice(0, 10)
  const conPrimato = inOrdine.filter((r) => r.primato)
  const spiegato = conPrimato[spiega % Math.max(1, conPrimato.length)]
  return (
    <PaginaTv pagina={200} className="classifica-tv">
      <Fondo r={1} righe={2} tinta="blu" />
      <T r={1} c={1} tinta="giallo" doppia come="h2">{titolo}</T>
      {pagine.length > 1 && <T r={1} fine={39} doppia>{`${n + 1}/${pagine.length}`}</T>}
      {primati && <T r={3} c={4} tinta="ciano">Uno a testa, meritato</T>}
      {colonne.map((c) => <T key={c.titolo} r={3} fine={c.fine} tinta="ciano">{c.titolo}</T>)}
      {inOrdine.map((r, i) => (
        <span key={r.id} className="classifica-riga">
          {i % 2 === 0 && <Fondo r={4 + i * 2} righe={2} tinta="notte" />}
          <T r={4 + i * 2} fine={2} tinta="verde" doppia>{ordine ? i + 1 : r.posto}</T>
          <T r={4 + i * 2} c={4} tinta={i === 0 ? 'giallo' : 'bianco'} doppia>{entro(r.nome, nome)}</T>
          {colonne.map((c) => { const [v, tinta] = c.cella(r); return <T key={c.titolo} r={4 + i * 2} fine={c.fine} tinta={tinta} doppia>{v}</T> })}
          {primati && <T r={4 + i * 2} c={16} tinta={r.primato ? COLORI_PRIMATI[i % 4] : 'bianco'} doppia>{r.primato?.titolo ?? 'Ancora niente'}</T>}
        </span>
      ))}
      <T r={24} tinta="magenta">{primati && spiegato ? entro(`${entro(spiegato.nome, 10)}: ${spiegato.primato!.dice}`, 40) : nota}</T>
      {pagine.length > 1 && !primati && <T r={24} fine={40} tinta="giallo">segue</T>}
    </PaginaTv>
  )
}
