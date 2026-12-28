import { useEffect, useState } from 'react'
import { Spunta } from '../../comune/win98/Win98'
import { dalMac, scegliEstratti, trovaEstratti, useQuantiEstratti } from './estratti'

/** Gli estratti. Dal Mac si trovano da soli e non c'è niente da fare; solo dal sito si sceglie la cartella. */
export default function PreparaTv() {
  const n = useQuantiEstratti()
  const [cercati, setCercati] = useState(false)
  useEffect(() => { trovaEstratti().then(() => setCercati(true)) }, [])
  if (dalMac) {
    // Si parla solo se qualcosa non va.
    return cercati && !n ? <p><b>Non trovo i brani dello Squizz: chiudi la finestra di Prova Spotify e riaprila.</b></p> : null
  }
  return (
    <label className="sq-cartella">
      <Spunta si={n > 0}>{n ? `Squizz: ${n} estratti pronti` : 'Squizz SENZA brani: tocca qui e scegli la cartella degli estratti'}</Spunta>
      {/* webkitdirectory non è tra gli attributi noti a React, ma tutti i browser da computer lo capiscono. */}
      <input type="file" multiple {...{ webkitdirectory: '' }} onChange={(e) => scegliEstratti(e.target.files)} />
    </label>
  )
}
