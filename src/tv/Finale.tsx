import { mancano } from '../comune/orologio'
import type { Serata } from '../comune/tipi'
import { Palco } from '../comune/Palco'
import { useBicchieri } from '../comune/bicchieri'
import { useClassifica } from '../comune/serata'
import { Cifre, Fondo, Foglio, Quadretti, T, TINTE, type Disegno, type Tinta } from '../comune/televideo/Teletext'
import { PaginaTv } from './PaginaTv'
import './finale.css'

export function Finale({ serata, ora }: { serata: Serata; ora: number }) {
  const { totale_s } = mancano(serata.mezzanotte, ora)
  return <div className="finale">{totale_s > 0 ? <Conto secondi={totale_s} serata={serata} /> : <Duemila />}</div>
}

// Una casella al secondo, tutto intorno allo schermo: 20 sopra, 10 a destra, 20 sotto, 10 a sinistra.
const CORNICE = [
  ...Array.from({ length: 20 }, (_, c) => [0, c]), ...Array.from({ length: 10 }, (_, r) => [r + 1, 19]),
  ...Array.from({ length: 20 }, (_, c) => [11, 19 - c]), ...Array.from({ length: 10 }, (_, r) => [10 - r, 0]),
]
const calice = (pieno: boolean): Disegno => {
  const w = 'bianco', g = pieno ? 'giallo' : null
  return [[w, null, null, w], [w, null, null, w], [w, g, g, w], [w, g, g, w], [w, g, g, w], [w, g, g, w], [null, w, w, null], [null, w, w, null], [w, w, w, w]]
}

function Conto({ secondi, serata: { prova, anno } }: { secondi: number; serata: Serata }) {
  const ultimi = secondi <= 10
  const { pieni } = useBicchieri()
  const quanti = Math.min(10, Math.max(pieni, useClassifica()?.length ?? 10))
  return (
    <Palco><div className="tt-tv"><Foglio>
      {CORNICE.map(([r, c], i) => <i key={i} className="tt-fondo" style={{ left: c * 52 + 3, top: Math.round(r * 58.3) + 3, width: 46, height: 52, background: i < secondi ? (ultimi ? TINTE.rosso : i % 2 ? TINTE.verde : TINTE.giallo) : TINTE.buio }} />)}
      {anno && <><Fondo r={22} c={32.5} colonne={5} tinta="ciano" /><T r={22} c={33} tinta="nero" className="tv-anno">{anno}</T></>}
      {prova && <T r={22} centro className="in-prova">MODALITÀ TEST</T>}
      <T r={ultimi ? 3 : 2.4} centro tinta={ultimi ? 'giallo' : 'ciano'} doppia>{ultimi ? 'TUTTI IN PIEDI!' : 'ULTIMO MINUTO DEL 1999'}</T>
      <Cifre key={ultimi ? secondi : 'minuto'} r={ultimi ? 6 : 5} testo={String(secondi)} tinta={ultimi ? 'bianco' : 'giallo'} grosse={ultimi ? 8 : 7} className={`cifroni ${ultimi ? 'botta' : ''}`} />
      {ultimi ? <T r={20} centro>BICCHIERI IN ALTO</T> : pieni > 0 ? (
        <>
          {Array.from({ length: quanti }, (_, i) => <Quadretti key={i} r={17} c={20.5 - quanti * 1.5 + i * 3} disegno={calice(i < pieni)} />)}
          <T r={20.3} centro>{`Bicchieri pieni: ${pieni} su ${quanti}`}</T>
        </>
      ) : <T r={18} centro>Riempite i bicchieri</T>}
    </Foglio></div></Palco>
  )
}

/** Caso sempre uguale, così la città non cambia a ogni disegno. */
function dado(seme: number) { return () => { seme = (seme * 16807) % 2147483647; return seme / 2147483647 } }
const CITTA = (() => {
  const caso = dado(5), cielo: Disegno = Array.from({ length: 18 }, () => Array<Tinta | null>(80).fill(null))
  for (let x = 0; x < 80;) {
    const l = 4 + Math.floor(caso() * 4), h = 5 + Math.floor(caso() * 8)
    for (let xx = x; xx < Math.min(80, x + l); xx++) for (let y = 18 - h; y < 18; y++) cielo[y][xx] = 'blu'
    for (let y = 20 - h; y < 17; y += 2) for (let xx = x + 1; xx < Math.min(80, x + l - 1); xx += 2) if (caso() < 0.48) cielo[y][xx] = 'giallo'
    x += l + (caso() < 0.5 ? 0 : 1)
  }
  return cielo
})()
function fuoco(raggio: number, dentro: Tinta, fuori: Tinta, aperto: boolean): Disegno {
  const n = raggio * 2 + 2, g: Disegno = Array.from({ length: n }, () => Array<Tinta | null>(n).fill(null))
  for (let k = 0; k < 12; k++) for (let q = 1; q <= raggio; q++) {
    if (aperto ? q < raggio * (k % 2 ? 0.38 : 0.55) : q > raggio * 0.5) continue
    const a = Math.PI * 2 * k / 12, x = Math.round(raggio + q * Math.cos(a)), y = Math.round(raggio + q * Math.sin(a) * 0.95)
    g[y][x] = q < raggio * 0.78 ? dentro : fuori
    if (aperto && q === raggio) g[y][x < raggio ? x + 1 : x - 1] = fuori
  }
  if (!aperto) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) g[raggio + dy][raggio + dx] = 'bianco'
  return g
}
const FUOCHI: [number, number, number, Tinta, Tinta][] = [[1, 0, 10, 'rosso', 'giallo'], [1, 29, 10, 'ciano', 'bianco'], [1, 15, 9, 'magenta', 'giallo'], [9, 31, 8, 'verde', 'giallo'], [9, 0, 8, 'giallo', 'rosso'], [15.6, 8, 7, 'ciano', 'bianco'], [15.6, 25, 7, 'rosso', 'giallo']]
const SCHERMATE = [0, 1].map((fase) => FUOCHI.map(([r, c, raggio, a, b], i) => ({ r, c, disegno: fuoco(raggio, a, b, (i + fase) % 2 === 1) })))

function Duemila() {
  return (
    <PaginaTv pagina={800}>
      <Quadretti r={18} c={0} disegno={CITTA} />
      {SCHERMATE.map((s, fase) => <div key={fase} className={fase ? 'tt-b' : 'tt-a'}>{s.map((f) => <Quadretti key={`${f.r} ${f.c}`} r={f.r} c={f.c} disegno={f.disegno} />)}</div>)}
      <Cifre r={7.6} testo="2000" className="cifroni duemila" />
      <Cifre r={7.6} testo="2027" tinta="bianco" className="ventisette" />
      <T r={13.4} centro doppia>BUON ANNO, DISAGIATI</T>
      <Fondo r={24} tinta="rosso" />
      <T r={24} centro>Il computer è sopravvissuto. Brindate!</T>
    </PaginaTv>
  )
}
