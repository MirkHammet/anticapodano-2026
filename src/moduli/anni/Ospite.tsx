import { Cromo } from '../../comune/ps1/Ps1'
import { useAnni } from './motore'
import './anni.css'

export default function Ospite() {
  const { stato, pagina } = useAnni()
  return (
    <section className="ps1 ps1-telefono anni-telefono">
      <Cromo className="anni-telefono-anno">{stato?.anno}</Cromo>
      <p>{pagina?.titolo}</p>
      <Cromo k="s">Guarda la TV!</Cromo>
    </section>
  )
}
