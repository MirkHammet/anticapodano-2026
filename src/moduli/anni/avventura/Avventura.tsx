import type { ReactNode } from 'react'
import { Palco } from '../../../comune/Palco'
import { useSerata } from '../../../comune/serata'
import { useConta, type Vista } from '../motore'
import isola from './isola.webp'
import titolo from './1989.webp'
import './avventura.css'

/* Avventura grafica a 256 colori, solo per il 1989: un pixel della scena sono quattro dello schermo.
   Omaggio al genere: scene, lettere e oggetti sono disegnati da noi. */

function Schermo({ className, children }: { className: string; children: ReactNode }) {
  const { serata } = useSerata()
  return (
    <Palco>
      <div className={`avventura ${className}`}>
        {children}
        {serata?.prova && <p className="in-prova">MODALITÀ TEST</p>}
      </div>
    </Palco>
  )
}

/** Una battuta per riga, se ci sta: non si spezza a metà frase. */
const Battute = ({ testo }: { testo: string }) => testo.split(/(?<=[.!?…]) /).map((f, i) => <span key={i}>{f} </span>)

export const ISOLA = isola
export const Anno1989 = () => <img className="avventura-anno" src={titolo} alt="1989" />

/** Isola dei pirati di notte: ogni anno della serata è un dischetto. */
export function AperturaAvventura({ pagina, stato }: Vista) {
  const secondi = useConta(stato)
  return (
    <Schermo className="anni-apertura avventura-apertura">
      <img className="avventura-scena" src={isola} alt="" />
      <Anno1989 />
      <div className="avventura-titolo"><h2>{pagina.titolo}</h2>{pagina.testo && <p><Battute testo={pagina.testo} /></p>}</div>
      <div className="avventura-dischi">
        <ol>{Array.from({ length: 12 }, (_, i) => <li key={i} className={i === 0 ? 'qui' : ''}>’{String(1989 + i).slice(2)}</li>)}</ol>
        <p>Inserire il disco 2 {!stato.pausa && <b>tra {secondi}</b>}</p>
      </div>
    </Schermo>
  )
}

const VERBI = ['Dai', 'Prendi', 'Usa', 'Apri', 'Guarda', 'Spingi', 'Chiudi', 'Ascolta', 'Tira']
/** Per ogni tipo di ricordo: il verbo acceso e l'oggetto che finisce nell'inventario (posto in `oggetti.webp`). */
const TIPI: Record<string, [verbo: string, oggetto: number]> = {
  televisione: ['Guarda', 1], computer: ['Usa', 2], musica: ['Ascolta', 3], sigle: ['Ascolta', 3], giocattoli: ['Prendi', 4], cinema: ['Guarda', 5], videogiochi: ['Usa', 6],
}
const tipo = (t: string) => TIPI[t.toLowerCase()] ?? ['Guarda', 7]
const Oggetto = ({ n, nuovo }: { n: number; nuovo?: boolean }) => <li className={nuovo ? 'nuovo' : ''}><i style={{ backgroundPositionX: n * -64 }} /></li>

/** Scena sopra, col testo parlato; sotto frase, verbi e inventario, che raccoglie un oggetto per ogni ricordo visto. */
export function PaginaAvventura({ anno, pagina, quante, righe }: Vista) {
  const [verbo] = tipo(pagina.tipo)
  const visti = righe.filter((r) => r.ordine > 0 && r.ordine <= pagina.ordine)
  return (
    <Schermo className="avventura-pagina">
      {pagina.immagine && <img className="avventura-scena" src={pagina.immagine} alt="" />}
      <p className="avventura-parlato"><Battute testo={pagina.testo} /></p>
      <div className="avventura-frase"><p>{verbo}</p><h2>{pagina.titolo}</h2><p>{pagina.data}</p><p className="tv-anno">{anno}</p><p className="anni-numero">{pagina.ordine}/{quante}</p></div>
      <ul className="avventura-verbi">{VERBI.map((v) => <li key={v} className={v === verbo ? 'acceso' : ''}>{v}</li>)}</ul>
      {/* Il pollo di gomma c'è sempre: non serve a niente, come da tradizione. */}
      <ul className="avventura-oggetti"><Oggetto n={0} />{visti.map((r) => <Oggetto key={r.ordine} n={tipo(r.tipo)[1]} nuovo={r === pagina} />)}</ul>
    </Schermo>
  )
}
