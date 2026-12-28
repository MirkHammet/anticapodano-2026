import { Cromo } from '../../comune/ps1/Ps1'
import { Anno1989, ISOLA } from './avventura/Avventura'
import { stileAnno, useAnni } from './motore'
import './anni.css'

export default function Ospite() {
  const { stato, pagina } = useAnni()
  if (stato?.anno && stileAnno(stato.anno) === 'avventura') return (
    <section className="avventura avventura-telefono" style={{ backgroundImage: `url(${ISOLA})` }}>
      <Anno1989 />
      <div className="avventura-titolo"><h2>{pagina?.titolo}</h2><p>Guarda la TV!</p></div>
    </section>
  )
  return (
    <section className="ps1 ps1-telefono anni-telefono">
      <Cromo className="anni-telefono-anno">{stato?.anno}</Cromo>
      <p>{pagina?.titolo}</p>
      <Cromo k="s">Guarda la TV!</Cromo>
    </section>
  )
}
