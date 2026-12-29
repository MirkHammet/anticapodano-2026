import { useEffect, useState } from 'react'

/** In fondo a un elenco la domanda è più alta del tasto: si scorre quanto basta a leggerla. */
const inVista = (e: HTMLSpanElement | null) => e?.closest('.scorre li')?.scrollIntoView({ block: 'nearest' })

/** Tasto che chiede conferma nello stesso punto: niente finestre che coprono la regia. Dopo 6 secondi ci ripensa. */
export function Conferma({ testo, domanda, fai, className = '' }: { testo: string; domanda: string; fai: () => void; className?: string }) {
  const [chiede, setChiede] = useState(false)
  useEffect(() => {
    if (!chiede) return
    const t = window.setTimeout(() => setChiede(false), 6_000)
    return () => clearTimeout(t)
  }, [chiede])
  if (!chiede) return <button className={className} onClick={() => setChiede(true)}>{testo}</button>
  return (
    <span className="conferma" ref={inVista}>
      <span>{domanda}</span>
      <button className="pericolo" onClick={() => { setChiede(false); fai() }}>Sì</button>
      <button onClick={() => setChiede(false)}>No</button>
    </span>
  )
}
