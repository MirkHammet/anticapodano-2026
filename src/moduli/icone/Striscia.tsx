import { useEffect, useState } from 'react'

/** Anima una striscia di fotogrammi 256x256 disposti 4 per riga. Senza ciclo si ferma sull'ultimo. */
export function Striscia({ src, quanti, ciclo, specchia }: { src: string; quanti: number; ciclo?: boolean; specchia?: boolean }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    if (ciclo && matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setInterval(() => setN((v) => (v + 1 < quanti ? v + 1 : ciclo ? 0 : v)), 90)
    return () => clearInterval(t)
  }, [src, quanti, ciclo])
  const righe = Math.ceil(quanti / 4)
  return <div className="icona-striscia" style={{
    backgroundImage: `url(${src})`, backgroundSize: `400% ${righe * 100}%`, transform: specchia ? 'scaleX(-1)' : undefined,
    backgroundPosition: `${(n % 4) * (100 / 3)}% ${righe > 1 ? Math.floor(n / 4) * (100 / (righe - 1)) : 0}%`,
  }} />
}
