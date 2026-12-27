import { useState } from 'react'
import { Foto } from '../comune/Foto'
import { rifaiAvatar, useFacce } from '../comune/facce'
import { usePersone } from '../comune/persone'

/** Chi ha messo la faccia e chi no. La regia può caricarla per gli altri, anche a serata iniziata. */
export function Facce() {
  const facce = useFacce()
  const { persone } = usePersone()
  const [errore, setErrore] = useState<string | null>(null)
  if (!facce) return null
  const senza = persone.filter((p) => !facce[p.id]?.avatar).length
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>FACCE</span><span>{senza ? `ne mancano ${senza}` : 'ci sono tutte'}</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <ul className="movimenti">
        {persone.map((p) => {
          const f = facce[p.id]
          return (
            <li key={p.id}><span className="facce facce-piccole">{f && <img src={f.faccia} alt="" />}{f?.avatar && <img src={f.avatar} alt="" className="pixel" />}{p.nome}{!f && ': manca'}</span>
              {f && <button className="piccolo" onClick={async () => setErrore(await rifaiAvatar(p.id, f.faccia))}>Rifai avatar</button>}
              <Foto chi={p.id} testo={f ? 'Cambia' : 'Carica'} className="piccolo" /></li>
          )
        })}
      </ul>
    </section>
  )
}
