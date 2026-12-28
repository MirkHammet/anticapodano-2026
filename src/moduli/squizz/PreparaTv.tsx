import { useEffect } from 'react'
import { Spunta } from '../../comune/win98/Win98'
import { scegliEstratti, trovaEstratti, useQuantiEstratti } from './estratti'

/** Prima di accendere la TV: gli estratti. Dal Mac si trovano da soli; se mancano si sceglie la cartella, o si gioca senza brani. */
export default function PreparaTv() {
  const n = useQuantiEstratti()
  useEffect(() => { trovaEstratti() }, [])
  return (
    <label className="sq-cartella">
      <Spunta si={n > 0}>{n ? `Squizz: ${n} estratti pronti` : 'Squizz SENZA brani: tocca qui e scegli la cartella degli estratti'}</Spunta>
      {/* webkitdirectory non è tra gli attributi noti a React, ma tutti i browser da computer lo capiscono. */}
      <input type="file" multiple {...{ webkitdirectory: '' }} onChange={(e) => scegliEstratti(e.target.files)} />
    </label>
  )
}
