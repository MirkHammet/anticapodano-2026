import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import './palco.css'

/** Palco fisso da 1280x720 per la TV: si disegna a misure fisse e si ingrandisce fino a riempire lo spazio che c'è. */
export function Palco({ children, className = '' }: { children: ReactNode; className?: string }) {
  const fuori = useRef<HTMLDivElement>(null)
  const [scala, setScala] = useState(1)
  useLayoutEffect(() => {
    const e = fuori.current!
    const misura = () => setScala(Math.min(e.clientWidth / 1280, e.clientHeight / 720) || 1)
    misura()
    const o = new ResizeObserver(misura)
    o.observe(e)
    return () => o.disconnect()
  }, [])
  // zoom e non transform: i caratteri si ridisegnano alla grandezza vera e restano nitidi.
  return <div ref={fuori} className={`palco ${className}`}><div style={{ zoom: scala }}>{children}</div></div>
}
