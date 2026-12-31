import { useState, type PointerEvent } from 'react'
import type { Ovale } from '../comune/avatar'
import { faiAvatar } from '../comune/avatarMancanti'
import { Foto } from '../comune/Foto'
import { chiama } from '../comune/diretta'
import { rileggiDonne, rileggiFacce, useDonne, useFacce } from '../comune/facce'
import { rileggiModelli, useChiHaModello } from '../comune/figura/Figura'
import { usePersone } from '../comune/persone'
import { Attendi, Errore, Gruppo } from './Pezzi'

/** Chi ha messo la faccia e chi no. La regia può caricarla per gli altri e fare gli avatar, anche a serata iniziata. */
export function Facce() {
  const facce = useFacce()
  const in3d = useChiHaModello()
  const donne = useDonne()
  const { persone } = usePersone()
  const [avviso, setAvviso] = useState<string | null>(null)
  const [occupata, setOccupata] = useState<string | null>(null)
  const [aMano, setAMano] = useState<string | null>(null)
  if (!facce) return <Attendi />
  const senza = persone.filter((p) => !facce[p.id]?.avatar).length
  const fai = async (p: { id: string; nome: string }, ovale?: Ovale) => {
    setAvviso(null)
    setOccupata(p.id)
    const e = await faiAvatar(p.id, facce[p.id].faccia, ovale)
    setOccupata(null)
    setAMano(e === 'senza volto' ? p.id : null)
    if (e === 'senza volto') setAvviso(`Non riconosco la faccia di ${p.nome}: metti tu l'ovale.`)
    if (e === 'errore') setAvviso('L\'avatar non è riuscito. Riprova.')
  }
  /** La TV rifà da sola l'avatar di chi cambia: il database toglie quello vecchio. */
  const segna = async (chi: string, donna: boolean) => {
    setAvviso(await chiama('avatar_donna', { chi, donna }))
    rileggiDonne()
    rileggiFacce()
    rileggiModelli()
  }
  const scelto = persone.find((p) => p.id === aMano)
  return (
    <Gruppo titolo={senza ? `Facce: ne mancano ${senza}` : 'Facce: ci sono tutte'} className="regia-facce riempie" spiega="Ognuno mette la sua dal telefono, ma puoi caricarla tu. A mano serve quando il volto non si riconosce. ♀ premuto = avatar da donna: lo rifà la TV.">
      <Errore testo={avviso} />
      {scelto && facce[scelto.id] && <OvaleAMano key={scelto.id} nome={scelto.nome} foto={facce[scelto.id].faccia} fai={(o) => fai(scelto, o)} chiudi={() => { setAMano(null); setAvviso(null) }} />}
      <ul className="regia-lista scorre">
        {persone.map((p) => {
          const f = facce[p.id]
          return (
            <li key={p.id}><span className="facce facce-piccole cresce">{f && <img src={f.faccia} alt="" />}{f?.avatar && <img src={f.avatar} alt={`Avatar di ${p.nome}`} />}{p.nome}{!f && ': manca'}{f?.avatar && in3d && !in3d.has(p.id) && ': da rifare in 3D'}</span>
              {donne && <button aria-label={`Avatar da donna per ${p.nome}`} aria-pressed={donne.has(p.id)} disabled={!!occupata} onClick={() => segna(p.id, !donne.has(p.id))}>{'\u2640\uFE0E'}</button>}
              {f && (occupata === p.id ? <span>Lo faccio...</span> : <>
                <button disabled={!!occupata} aria-label={`${f.avatar ? 'Rifai' : 'Fai'} avatar`} onClick={() => fai(p)}>{f.avatar ? 'Rifai' : 'Fai'}</button>
                <button disabled={!!occupata} onClick={() => setAMano(p.id)}>A mano</button>
              </>)}
              <Foto chi={p.id} /></li>
          )
        })}
      </ul>
      <p className="nota">La TV fa da sola gli avatar che mancano, tra un gioco e l'altro. Farli da qui scarica 33 MB la prima volta: usa il Wi-Fi.</p>
    </Gruppo>
  )
}

/** L'ovale del volto trascinato sulla foto, per maschere, teschi e facce di lato. */
function OvaleAMano({ nome, foto, fai, chiudi }: { nome: string; foto: string; fai: (o: Ovale) => void; chiudi: () => void }) {
  const [o, setO] = useState({ x: 0.5, y: 0.5, w: 0.4, h: 0.55, r: 0 })
  const sposta = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.buttons) return
    const b = e.currentTarget.getBoundingClientRect()
    const tra = (v: number) => Math.min(1, Math.max(0, v))
    setO((v) => ({ ...v, x: tra((e.clientX - b.left) / b.width), y: tra((e.clientY - b.top) / b.height) }))
  }
  const cursore = (testo: string, chiave: 'w' | 'h' | 'r', min: number, max: number, passo: number) => (
    <label>{testo}<input type="range" min={min} max={max} step={passo} value={o[chiave]} onChange={(e) => setO({ ...o, [chiave]: Number(e.target.value) })} /></label>
  )
  return (
    <div className="ovale">
      <p>{nome}: trascina l'ovale sulla faccia, dalla fronte al mento.</p>
      <div className="ovale-foto" onPointerDown={sposta} onPointerMove={sposta}>
        <img src={foto} alt="" draggable={false} />
        <span style={{ left: `${(o.x - o.w / 2) * 100}%`, top: `${(o.y - o.h / 2) * 100}%`, width: `${o.w * 100}%`, height: `${o.h * 100}%`, transform: `rotate(${o.r}deg)` }} />
      </div>
      {cursore('Larghezza', 'w', 0.05, 1, 0.01)}
      {cursore('Altezza', 'h', 0.05, 1, 0.01)}
      {cursore('Inclinazione', 'r', -45, 45, 1)}
      <div className="scelte"><button className="w98-principale" onClick={() => fai(o)}>Fai l'avatar</button><button onClick={chiudi}>Lascia stare</button></div>
    </div>
  )
}
