import { Spunta } from '../../comune/win98/Win98'
import { scegliEstratti, useQuantiEstratti } from './estratti'

/** Prima di accendere la TV: la cartella degli estratti sul Mac. Si può saltare. */
export default function PreparaTv() {
  const n = useQuantiEstratti()
  return (
    <label className="sq-cartella">
      <Spunta si={n > 0}>{n ? `Squizz: ${n} estratti pronti` : 'Squizz: scegli la cartella degli estratti (facoltativo)'}</Spunta>
      {/* webkitdirectory non è tra gli attributi noti a React, ma tutti i browser da computer lo capiscono. */}
      <input type="file" multiple {...{ webkitdirectory: '' }} onChange={(e) => scegliEstratti(e.target.files)} />
    </label>
  )
}
