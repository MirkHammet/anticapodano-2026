import { useEffect, useRef, useState } from 'react'
import { useModello } from './modelli'
import './pezzo.css'

/**
 * Il pezzo presentato in TV: il modello 3D che gira a 360 gradi. Finché non è pronto, o se manca, si vede l'immagine.
 * Riempie il contenitore, che deve avere le sue misure. Quando cambia solo `oro` il giro prosegue.
 */
export function Pezzo({ gadget, oro, immagine }: { gadget: number | null; oro: boolean; immagine?: string }) {
  const dove = useRef<HTMLDivElement>(null)
  const pronto = useModello(gadget)
  const [gira, setGira] = useState(false)
  const scena = useRef<ReturnType<NonNullable<typeof pronto>['scena']['mostra']> | null>(null)
  const dorato = useRef(oro)
  useEffect(() => {
    if (!pronto || !dove.current) return
    try {
      scena.current = pronto.scena.mostra(dove.current, pronto.modello, pronto.colore, dorato.current)
      setGira(true)
    } catch { /* Senza WebGL resta l'immagine. */ }
    return () => { scena.current?.via(); scena.current = null; setGira(false) }
  }, [pronto])
  useEffect(() => { dorato.current = oro; scena.current?.oro(oro) }, [oro])
  return <div className="ga-pezzo" ref={dove}>{!gira && immagine && <img src={immagine} alt="" />}</div>
}
