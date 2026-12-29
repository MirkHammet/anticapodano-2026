import type { ReactNode } from 'react'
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

type Finestra = {
  titolo: ReactNode
  icona?: string
  menu?: string[]
  /** Riquadri in basso: il primo prende tutto lo spazio. */
  stato?: ReactNode[]
  /** Solo la crocetta, come negli avvisi. */
  avviso?: boolean
  className?: string
  children: ReactNode
}
export function Finestra({ titolo, icona, menu, stato, avviso, className = '', children }: Finestra) {
  return (
    <section className={`w98-finestra ${className}`}>
      <header className="w98-titolo">
        {icona && <Icona nome={icona} />}
        <h2>{titolo}</h2>
        <span className="w98-comandi" aria-hidden>
          {!avviso && <><i><Disegno d={RIDUCI} /></i><i><Disegno d={INGRANDISCI} /></i></>}<i><Disegno d={CHIUDI} /></i>
        </span>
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

/** La bandierina del tasto Start, disegnata da noi. */
export const Bandierina = () => (
  <svg viewBox="0 0 16 14" shapeRendering="crispEdges" aria-hidden>
    <path d="M1 2h3v11H1z" fill="#e02020" /><path d="M4 1h4v11H4z" fill="#20b030" /><path d="M8 2h4v11H8z" fill="#f0d010" /><path d="M12 1h3v11h-3z" fill="#20b0e0" />
    <path d="M0 1h1v13H0zM1 1h3v1H1zM4 0h4v1H4zM8 1h4v1H8zM12 0h3v1h-3zM15 1h1v12h-1zM1 13h3v1H1zM4 12h4v1H4zM8 13h4v1H8zM12 12h3v1h-3z" />
  </svg>
)

/** Avviso con icona, titolo grosso e una riga sotto. Sta dentro una finestra. */
export function Avviso({ icona, lato = 64, titolo, children }: { icona: string; lato?: number; titolo: ReactNode; children?: ReactNode }) {
  return <div className="w98-avviso"><Icona nome={icona} lato={lato} /><div><b>{titolo}</b>{children && <p>{children}</p>}</div></div>
}
