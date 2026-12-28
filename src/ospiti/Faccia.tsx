import { Foto } from '../comune/Foto'
import { useFacce } from '../comune/facce'
import { useSessione } from '../comune/sessione'

export default function Faccia() {
  const { profilo } = useSessione()
  const mia = useFacce(profilo?.id)?.[profilo?.id ?? '']
  if (!profilo) return null
  return (
    <section className="casa">
      <h2 className="fascia"><span>LA MIA FACCIA</span></h2>
      <p>Serve la tua faccia più brutta. Diventa il tuo personaggio nei giochi, e finisce in TV davanti a tutti.</p>
      {mia && <div className="facce"><img src={mia.faccia} alt="La tua foto" />{mia.avatar && <img src={mia.avatar} alt="Il tuo personaggio" />}</div>}
      {mia && !mia.avatar && <p className="ciano">Il tuo personaggio arriva tra poco, lo prepara la TV.</p>}
      <Foto chi={profilo.id} testo={mia ? 'Cambia foto' : 'Metti la foto'} />
      <p className="nota">La vede solo chi è invitato.</p>
    </section>
  )
}
