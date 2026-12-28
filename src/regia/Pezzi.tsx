import { createContext, useContext, type ReactNode } from 'react'

// Pezzi comuni delle schede di regia. Vanno dentro un contenitore "regia w98".

/** Acceso dal "?" nel titolo della finestra: ogni riquadro dice a cosa serve. */
export const Aiuto = createContext(false)

/** Riquadro col titolo sul bordo. `spiega` compare quando l'aiuto è acceso. */
export function Gruppo({ titolo, spiega, largo, className = '', children }: { titolo: ReactNode; spiega?: string; largo?: boolean; className?: string; children: ReactNode }) {
  const aiuto = useContext(Aiuto)
  return (
    <section className={`gruppo ${largo ? 'largo' : ''} ${className}`}>
      <h3>{titolo}</h3>
      {aiuto && spiega && <p className="spiega">{spiega}</p>}
      {children}
    </section>
  )
}

/** Fila di tasti in cui ne resta premuto uno solo. */
export function Scelta<T extends number | string>({ nome, valori, attuale, fai, scrivi = String }: { nome: string; valori: readonly T[]; attuale: T | null | undefined; fai: (v: T) => void; scrivi?: (v: T) => string }) {
  return (
    <div className="scelta" role="group" aria-label={nome}>
      <span>{nome}</span>
      <div>{valori.map((v) => <button key={v} aria-pressed={v === attuale} onClick={() => fai(v)}>{scrivi(v)}</button>)}</div>
    </div>
  )
}

/** Lucetta: verde a posto, giallo a metà, rosso guasto, grigio spento. */
export const Luce = ({ di }: { di: 'verde' | 'giallo' | 'rosso' | 'spenta' }) => <i className={`luce ${di}`} aria-hidden />

export const Errore = ({ testo }: { testo: string | null }) => (testo ? <p className="regia-errore largo" role="alert">{testo}</p> : null)

export const Attendi = () => <p>Attendere, prego...</p>

/** 90 diventa "1 min 30", 60 "1 min", 20 "20 s". */
export const durata = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ''}`)
