import { Foto } from '../comune/Foto'
import { useFacce } from '../comune/facce'
import { useSessione } from '../comune/sessione'
import { Finestra } from '../comune/win98/Win98'

export default function Faccia() {
  const { profilo } = useSessione()
  const mia = useFacce(profilo?.id)?.[profilo?.id ?? '']
  if (!profilo) return null
  return (
    <Finestra className="faccia" titolo="La mia faccia" icona="persona" avviso stato={['La vede solo chi è invitato']}>
      <p>Serve la tua faccia più brutta. Diventa il tuo personaggio nei giochi, e finisce in TV davanti a tutti.</p>
      {mia && <div className="facce"><img src={mia.faccia} alt="La tua foto" />{mia.avatar && <img src={mia.avatar} alt="Il tuo personaggio" />}</div>}
      {mia && !mia.avatar && <p><b>Il tuo personaggio arriva tra poco</b>, lo prepara la TV.</p>}
      <Foto chi={profilo.id} testo={mia ? 'Cambia foto' : 'Metti la foto'} />
    </Finestra>
  )
}
