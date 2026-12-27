import { useEffect, useState } from 'react'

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
    <span className="conferma">
      <span>{domanda}</span>
      <button className="tasto-rosso" onClick={() => { setChiede(false); fai() }}>Sì</button>
      <button onClick={() => setChiede(false)}>No</button>
    </span>
  )
}
