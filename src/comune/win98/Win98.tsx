import { createContext, useContext, type ReactNode } from 'react'
import './win98.css'

// Pezzi di Windows 98 per telefoni e TV. Vanno dentro un contenitore con classe "w98".

const FILE = import.meta.glob<string>('./icone/*.png', { eager: true, import: 'default' })

/** Icona 32x32 disegnata da noi (cartella icone/). `lato` meglio multiplo di 16. */
export function Icona({ nome, lato = 32 }: { nome: string; lato?: number }) {
  return <img className="w98-icona" src={FILE[`./icone/${nome}.png`]} width={lato} height={lato} alt="" draggable={false} />
}

const RIDUCI = 'M0 6h6v2H0z'
const INGRANDISCI = 'M0 0h8v2H0zM0 2h1v5H0zM7 2h1v5H7zM0 7h8v1H0z'
const CHIUDI = 'M0 1h2v1h1v1h2V2h1V1h2v1H7v1H6v1H5v1h1v1h1v1h1v1H6V7H5V6H3v1H2v1H0V7h1V6h1V5h1V4H2V3H1V2H0z'
const Disegno = ({ d }: { d: string }) => <svg viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden><path d={d} /></svg>

/** Cosa fa la X di tutte le finestre qui sotto. I telefoni ci mettono il ritorno al Desktop; dove non c'è (TV, regia) la X è solo disegnata. */
export const Uscita = createContext<(() => void) | undefined>(undefined)

type Finestra = {
  titolo: ReactNode
  icona?: string
  menu?: string[]
  /** Riquadri in basso: il primo prende tutto lo spazio. */
  stato?: ReactNode[]
  /** Solo la crocetta, come negli avvisi. */
  avviso?: boolean
  /** Cosa fa la X di questa finestra, se non è quella di `Uscita`. Con `false` non c'è: non resterebbe niente da chiudere. */
  chiudi?: (() => void) | false
  className?: string
  children: ReactNode
}
export function Finestra({ titolo, icona, menu, stato, avviso, chiudi, className = '', children }: Finestra) {
  const uscita = useContext(Uscita)
  const fai = chiudi ?? uscita
  return (
    <section className={`w98-finestra ${className}`}>
      <header className="w98-titolo">
        {icona && <Icona nome={icona} />}
        <h2>{titolo}</h2>
        {(!avviso || fai !== false) && (
          <span className="w98-comandi" aria-hidden={fai ? undefined : true}>
            {!avviso && <><i><Disegno d={RIDUCI} /></i><i><Disegno d={INGRANDISCI} /></i></>}
            {fai ? <button type="button" aria-label="Chiudi" onClick={fai}><Disegno d={CHIUDI} /></button> : fai !== false && <i><Disegno d={CHIUDI} /></i>}
          </span>
        )}
      </header>
      {menu && <div className="w98-menu" aria-hidden>{menu.map((m) => <span key={m}>{m}</span>)}</div>}
      <div className="w98-corpo">{children}</div>
      {stato && <footer className="w98-stato">{stato.map((s, i) => <div key={i}>{s}</div>)}</footer>}
    </section>
  )
}

/** Barra del tempo. `resta` da 1 (piena) a 0. */
export function Blocchi({ resta, quanti, poco, className = '' }: { resta: number; quanti: number; poco?: boolean; className?: string }) {
  const pieni = Math.ceil(resta * quanti)
  return <div className={`w98-blocchi ${poco ? 'poco' : ''} ${className}`} aria-hidden>{Array.from({ length: quanti }, (_, i) => <span key={i} className={i < pieni ? 'pieno' : ''} />)}</div>
}

export const SEGMENTI: Record<string, string> = { a: 'M2 1h9l-3 3h-3z', b: 'M12 2v9l-3-2v-4z', c: 'M12 13v9l-3-3v-4z', d: 'M2 23h9l-3-3h-3z', e: 'M1 13v9l3-3v-4z', f: 'M1 2v9l3-2v-4z', g: 'M3 12l2-1.500h3l2 1.500-2 1.500h-3z' }
export const ACCESI: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' }

/** Cifre rosse da campo minato. */
export function Led({ testo, alto = 66, verde, nome }: { testo: string; alto?: number; verde?: boolean; nome?: string }) {
  return (
    <span className="w98-led" role="img" aria-label={`${nome ? `${nome}: ` : ''}${testo}`}>
      <svg viewBox={`0 0 ${13 * testo.length} 24`} style={{ height: alto }} aria-hidden>
        {[...testo].map((c, i) => (
          <g key={i} transform={`translate(${13 * i} 0)`}>
            {Object.entries(SEGMENTI).map(([s, d]) => <path key={s} d={d} fill={ACCESI[c]?.includes(s) ? (verde ? '#00d040' : '#ff0000') : (verde ? '#063a14' : '#2c0000')} />)}
          </g>
        ))}
      </svg>
    </span>
  )
}
/** 7 diventa "07", il vuoto due trattini. */
export const due = (n: number | null) => (n === null ? '--' : String(Math.min(99, n)).padStart(2, '0'))

export function Spunta({ si, children }: { si: boolean; children: ReactNode }) {
  return (
    <span className="w98-spunta">
      <i>{si && <svg viewBox="0 0 7 7" shapeRendering="crispEdges" role="img" aria-label="fatto"><path d="M0 2h1v1h1v1h1V3h1V2h1V1h1V0h1v3H6v1H5v1H4v1H3v1H2V6H1V5H0z" /></svg>}</i>
      <span>{children}</span>
    </span>
  )
}

/** La bandierina del tasto Start, disegnata da noi: quattro quadrati su due righe nella cornice nera, mossi dal vento. */
export const Bandierina = () => (
  <svg viewBox="0 0 15 13" shapeRendering="crispEdges" aria-hidden>
    <path fill="#e02020" d="M3 1h3v4h-3zM1 2h2v4h-2zM6 2h1v4h-1z" />
    <path fill="#20b030" d="M13 1h1v4h-1zM11 2h2v4h-2zM8 3h3v4h-3z" />
    <path fill="#2060d0" d="M3 6h3v4h-3zM1 7h2v4h-2zM6 7h1v4h-1z" />
    <path fill="#f0d010" d="M13 6h1v4h-1zM11 7h2v4h-2zM8 8h3v4h-3z" />
    <path d="M3 0h3v1h-3zM13 0h1v1h-1zM14 0h1v11h-1zM1 1h2v1h-2zM6 1h1v1h-1zM11 1h2v1h-2zM7 1h1v11h-1zM8 2h3v1h-3zM0 2h1v11h-1zM3 5h3v1h-3zM13 5h1v1h-1zM1 6h2v1h-2zM6 6h1v1h-1zM11 6h2v1h-2zM8 7h3v1h-3zM3 10h3v1h-3zM13 10h1v1h-1zM1 11h2v1h-2zM6 11h1v1h-1zM11 11h2v1h-2zM8 12h3v1h-3z" />
  </svg>
)

/** Avviso con icona, titolo grosso e una riga sotto. Sta dentro una finestra. */
export function Avviso({ icona, lato = 64, titolo, children }: { icona: string; lato?: number; titolo: ReactNode; children?: ReactNode }) {
  return <div className="w98-avviso"><Icona nome={icona} lato={lato} /><div><b>{titolo}</b>{children && <p>{children}</p>}</div></div>
}
