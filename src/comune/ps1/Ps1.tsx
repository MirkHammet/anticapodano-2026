import type { CSSProperties, ReactNode } from 'react'
import './ps1.css'

// Pezzi dei videogiochi di fine anni '90, per telefoni e TV: finestre blu col bordo oro, scritte cromate e inclinate,
// tacche dell'energia. Vanno dentro un contenitore con classe "ps1". Le scene in scene/ sono rese da noi, senza scritte.

/** Scritta cromata: g oro, s acciaio, r rosso, i ghiaccio. */
export function Cromo({ k = 'g', come: Come = 'p', className = '', children }: { k?: 'g' | 's' | 'r' | 'i'; come?: 'p' | 'h2' | 'span' | 'b'; className?: string; children: ReactNode }) {
  return <Come className={`cromo cromo-${k} ${className}`}><span>{children}</span></Come>
}

export function Riquadro({ tinta = 'blu', className = '', children }: { tinta?: 'blu' | 'rosso' | 'viola'; className?: string; children: ReactNode }) {
  return <div className={`ps1-riquadro ${tinta} ${className}`}>{children}</div>
}

/** Barra a tacche, come l'energia di un picchiaduro. */
export function Tacche({ piene, tutte = 10, tinta, verso = 'destra' }: { piene: number; tutte?: number; tinta: string; verso?: 'destra' | 'sinistra' }) {
  return (
    <span className="ps1-tacche" style={{ '--tinta': tinta } as CSSProperties} aria-hidden>
      {Array.from({ length: tutte }, (_, i) => <i key={i} className={(verso === 'destra' ? i : tutte - 1 - i) < piene ? 'piena' : ''} />)}
    </span>
  )
}
