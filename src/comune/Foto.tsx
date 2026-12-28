import { useState } from 'react'
import { Fotocamera } from './Fotocamera'
import { salvaFaccia } from './facce'

/** Due tasti, fotocamera e galleria: salvano la faccia di una persona. */
export function Foto({ chi }: { chi: string }) {
  const [scatta, setScatta] = useState(false)
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const salva = async (foto: Blob) => {
    setScatta(false)
    setInvio(true)
    setErrore(await salvaFaccia(chi, foto))
    setInvio(false)
  }
  return (
    <div className="foto-tasti">
      {invio ? <p role="status">Carico...</p> : (
        <>
          <button className="tasto-foto" onClick={() => setScatta(true)}>Fotocamera</button>
          <label className="tasto-foto">Galleria
            <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) salva(f) }} />
          </label>
        </>
      )}
      {errore && <p className="errore" role="alert">{errore}</p>}
      {scatta && <Fotocamera chiudi={() => setScatta(false)} usa={salva} />}
    </div>
  )
}
