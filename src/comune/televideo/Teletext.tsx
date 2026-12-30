import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import './teletext.css'

// Pagine a griglia come il Televideo vero: ogni lettera sta nella sua casella. Carattere Bedstead, di pubblico dominio.

export const TINTE = { bianco: '#fff', giallo: '#ff0', verde: '#0f0', ciano: '#0ff', rosso: '#f00', magenta: '#f0f', blu: '#00f', notte: '#000050', nero: '#000', buio: '#1c1c1c' } as const
export type Tinta = keyof typeof TINTE
type Griglia = { colonne: number; righe: number; lato: number; alto: number }
const Contesto = createContext<Griglia>({ colonne: 40, righe: 25, lato: 26, alto: 28 })

/** Taglia un testo alla larghezza che c'è: un nome lungo non deve rompere le colonne. */
export const entro = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}.` : t)

/** Foglio a misura fissa: lato e altezza della casella in pixel. */
export function Foglio({ colonne = 40, righe = 25, lato = 26, alto = 28, className = '', children }: Partial<Griglia> & { className?: string; children: ReactNode }) {
  return (
    <Contesto.Provider value={{ colonne, righe, lato, alto }}>
      <div className={`tt ${className}`} style={{ width: colonne * lato, height: righe * alto, fontSize: alto }}>{children}</div>
    </Contesto.Provider>
  )
}

/** Foglio che riempie lo spazio che ha, per i telefoni. */
export function FoglioElastico({ colonne, righe, altoMassimo = 30, children }: { colonne: number; righe: number; altoMassimo?: number; children: ReactNode }) {
  const fuori = useRef<HTMLDivElement>(null)
  const [misura, setMisura] = useState<{ lato: number; alto: number } | null>(null)
  useLayoutEffect(() => {
    const e = fuori.current!
    const misura = () => setMisura({ lato: e.clientWidth / colonne, alto: Math.min(altoMassimo, e.clientHeight / righe) })
    misura()
    const o = new ResizeObserver(misura)
    o.observe(e)
    return () => o.disconnect()
  }, [colonne, righe, altoMassimo])
  return <div ref={fuori} className="tt-elastico">{misura && <Foglio colonne={colonne} righe={righe} {...misura}>{children}</Foglio>}</div>
}

type Testo = {
  r: number
  /** Colonna di partenza. In alternativa `fine`: colonna dove il testo finisce (allineato a destra), o `centro`. */
  c?: number
  fine?: number
  centro?: boolean
  tinta?: Tinta
  /** Alta il doppio, come i titoli; con un numero, alta tante righe quante ne dice. */
  doppia?: boolean | number
  className?: string
  come?: 'span' | 'h2'
  children: string | number
}
export function T({ r, c = 0, fine, centro, tinta = 'bianco', doppia, className = '', come: Come = 'span', children }: Testo) {
  const { colonne, lato, alto } = useContext(Contesto)
  const testo = String(children)
  const inizio = centro ? (colonne - testo.length) / 2 : fine !== undefined ? fine - testo.length : c
  return <Come className={`tt-t ${className}`} style={{ left: inizio * lato, top: r * alto, color: TINTE[tinta], transform: `scale(${lato / (0.6 * alto)}, ${doppia === true ? 2 : doppia || 1})` }}>{testo}</Come>
}

export function Fondo({ r, c = 0, righe = 1, colonne: larghe, tinta, className = '' }: { r: number; c?: number; righe?: number; colonne?: number; tinta: Tinta; className?: string }) {
  const { colonne, lato, alto } = useContext(Contesto)
  return <i className={`tt-fondo ${className}`} style={{ left: c * lato, top: r * alto, width: (larghe ?? colonne - c) * lato, height: righe * alto, background: TINTE[tinta] }} />
}

export type Disegno = (Tinta | null)[][]
/** Disegno a quadretti: in ogni casella ne stanno 2 in larghezza e 3 in altezza. */
export function Quadretti({ r, c, disegno, className = '', nome, stile }: { r: number; c?: number; disegno: Disegno; className?: string; nome?: string; stile?: CSSProperties }) {
  const { colonne, lato, alto } = useContext(Contesto)
  const l = Math.max(...disegno.map((x) => x.length)), h = disegno.length
  const tratti: Partial<Record<Tinta, string>> = {}
  disegno.forEach((riga, y) => {
    for (let x = 0; x < riga.length;) {
      const k = riga[x]
      let n = x
      while (n < riga.length && riga[n] === k) n++
      if (k) tratti[k] = `${tratti[k] ?? ''}M${x} ${y}h${n - x}v1h-${n - x}z`
      x = n
    }
  })
  return (
    <svg className={`tt-quadretti ${className}`} viewBox={`0 0 ${l} ${h}`} preserveAspectRatio="none" shapeRendering="crispEdges" role={nome ? 'img' : undefined} aria-label={nome} aria-hidden={nome ? undefined : true}
      style={{ left: (c ?? (colonne - l / 2) / 2) * lato, top: r * alto, width: l * lato / 2, height: h * alto / 3, ...stile }}>
      {Object.entries(tratti).map(([k, d]) => <path key={k} fill={TINTE[k as Tinta]} d={d} />)}
    </svg>
  )
}

const CIFRE: Record<string, string> = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001010010', 8: '111101111101111', 9: '111101111001111', ':': '01010' }
/** Cifroni a quadretti, al centro del foglio. `grosse` = quadretti per punto. */
export function Cifre({ r, testo, tinta = 'giallo', grosse = 3, className = 'cifroni' }: { r: number; testo: string; tinta?: Tinta; grosse?: number; className?: string }) {
  const disegno: Disegno = []
  for (let y = 0; y < 5; y++) {
    const riga: (Tinta | null)[] = []
    ;[...testo].forEach((ch, i) => {
      const f = CIFRE[ch] ?? '', larga = f.length / 5
      if (i) riga.push(null, null)
      for (let x = 0; x < larga; x++) riga.push(...Array<Tinta | null>(grosse).fill(f[y * larga + x] === '1' ? tinta : null))
    })
    for (let k = 0; k < grosse; k++) disegno.push(riga)
  }
  return <Quadretti r={r} disegno={disegno} className={className} nome={testo} />
}
