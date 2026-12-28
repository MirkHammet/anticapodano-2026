import type { ReactNode } from 'react'
import { useFacce } from '../facce'
import { useSessione } from '../sessione'
import { ACCESI, SEGMENTI } from '../win98/Win98'
import comando from './comando.webp'
import './radio.css'

// Radio militare a fosfori verdi, per le missioni. Misure in pixel: sul telefono riempie lo schermo, in TV sta sul Palco.

export function Radio({ tv, className = '', children }: { tv?: boolean; className?: string; children: ReactNode }) {
  return (
    <section className={`radio ${tv ? 'radio-tv' : ''} ${className}`}>
      {children}
      <i className="radio-spazzata" aria-hidden />
      <i className="radio-righe" aria-hidden />
    </section>
  )
}

/** Cifre a segmenti: "500.01", "00.42". */
export function Cifre({ testo, alto, nome }: { testo: string; alto: number; nome?: string }) {
  let x = 0
  const pezzi = [...testo].map((c, i) => {
    const qui = x
    x += c === '.' ? 5 : 13
    return c === '.' ? <rect key={i} x={qui} y={20} width={3} height={3} fill="#a8ffd0" />
      : <g key={i} transform={`translate(${qui} 0)`}>{Object.entries(SEGMENTI).map(([s, d]) => <path key={s} d={d} fill={ACCESI[c]?.includes(s) ? '#a8ffd0' : '#0f3a24'} />)}</g>
  })
  return <svg className="radio-cifre" viewBox={`0 0 ${x} 24`} style={{ height: alto }} role="img" aria-label={`${nome ?? 'Frequenza'} ${testo}`}>{pezzi}</svg>
}

const Barre = () => <span className="radio-barre" aria-hidden>{[100, 87, 74, 61, 48, 35].map((l, i) => <i key={l} style={{ width: `${l}%`, animationDelay: `${-i * 0.17}s` }} />)}</span>

export function Frequenza({ testo, alto = 34, doppia }: { testo: string; alto?: number; doppia?: boolean }) {
  return <div className="radio-frequenza radio-riquadro"><Barre /><Cifre testo={testo} alto={alto} />{doppia && <Barre />}</div>
}

/** Chi parla alla radio: l'avatar tinto di verde, l'iniziale se manca. Senza `chi` è il Comando. */
export function Ritratto({ chi, nome }: { chi?: string; nome: string }) {
  return <div className="radio-ritratto">{chi ? <Agente chi={chi} nome={nome} /> : <img className="radio-comando" src={comando} alt="" />}</div>
}
function Agente({ chi, nome }: { chi: string; nome: string }) {
  const avatar = useFacce(chi)?.[chi]?.avatar
  return avatar ? <img className="radio-agente" src={avatar} alt="" /> : <b aria-hidden>{nome[0]}</b>
}

/** Testata del telefono, come nei codec: chi parla a sinistra, chi ascolta di fronte, in mezzo frequenza e battuta. */
export function Contatto({ chi, nome = 'Comando', detto, frequenza }: { chi?: string; nome?: string; detto: string; frequenza: string }) {
  const { profilo } = useSessione()
  return (
    <header className="radio-contatto">
      <Ritratto chi={chi} nome={nome} />
      <div>
        <Frequenza testo={frequenza} />
        <div className="radio-riquadro"><b>{nome}</b><p>{detto}</p></div>
      </div>
      {profilo && <div className="radio-ritratto radio-mio"><Agente chi={profilo.id} nome={profilo.nome} /></div>}
    </header>
  )
}
