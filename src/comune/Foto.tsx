import { useState } from 'react'
import { salvaFaccia } from './facce'

/** Bottone che apre fotocamera o galleria e salva la faccia di una persona. */
export function Foto({ chi, testo, className = 'tasto-verde' }: { chi: string; testo: string; className?: string }) {
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  return (
    <>
      <label className={`tasto-foto ${className}`}>{invio ? 'Carico...' : testo}
        <input type="file" accept="image/*" disabled={invio} onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setInvio(true)
          setErrore(await salvaFaccia(chi, file))
          setInvio(false)
        }} />
      </label>
      {errore && <p className="errore" role="alert">{errore}</p>}
    </>
  )
}
