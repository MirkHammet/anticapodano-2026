import { useState } from 'react'
import { Foto } from '../comune/Foto'
import { useFacce } from '../comune/facce'
import { Figura } from '../comune/figura/Figura'
import { POSE } from '../comune/figura/pose'
import { useSessione } from '../comune/sessione'
import { Finestra } from '../comune/win98/Win98'

export default function Faccia() {
  const { profilo } = useSessione()
  const mia = useFacce(profilo?.id)?.[profilo?.id ?? '']
  const [posa, setPosa] = useState(1)
  if (!profilo) return null
  return (
    <Finestra className="faccia" titolo="La mia faccia" icona="persona" avviso stato={['La vede solo chi è invitato']}>
      <p>Serve la tua faccia più brutta. Diventa il tuo personaggio nei giochi, e finisce in TV davanti a tutti.</p>
      {mia && !mia.avatar && <div className="facce"><img src={mia.faccia} alt="La tua foto" /></div>}
      {mia?.avatar && (
        <div className="faccia-figura">
          <Figura chi={profilo.id} immagine={mia.avatar} alt="Il tuo personaggio" posa={POSE[posa].id} gira />
          <button onClick={() => setPosa((posa + 1) % POSE.length)}>{POSE[posa].nome}: cambia posa</button>
          <small>Trascinalo col dito per girarlo.</small>
        </div>
      )}
      {mia && !mia.avatar && <p><b>Il tuo personaggio arriva tra poco</b>, lo prepara la TV.</p>}
      {mia && <p>Per cambiarla:</p>}
      <Foto chi={profilo.id} />
    </Finestra>
  )
}
