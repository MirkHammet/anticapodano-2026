import type { CSSProperties } from 'react'

/** Tabellone a caselle girevoli, come nel quiz della sera: le caselle vuote restano verdi. */
export function Tabellone({ righe, tinta }: { righe: string[]; tinta?: string }) {
  const n = Math.max(...righe.map((r) => r.length))
  return (
    <div className="rota-tabellone" role="img" aria-label={righe.join(' ')} style={{ '--n': n, color: tinta } as CSSProperties}>
      {righe.map((r, j) => {
        const pieno = r.padStart((n + r.length) >> 1).padEnd(n)
        return <div key={j}>{[...pieno].map((c, i) => <span key={i} className={c === ' ' ? '' : 'piena'} style={{ animationDelay: `${i * 0.05 + j * 0.12}s` }}>{c}</span>)}</div>
      })}
    </div>
  )
}
