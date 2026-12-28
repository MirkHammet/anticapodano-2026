import { useAnni } from './motore'

export default function Ospite() {
  const { stato, pagina } = useAnni()
  return (
    <div className="casa">
      <p className="giallo titolone">{stato?.anno}</p>
      <p>{pagina?.titolo}</p>
      <p className="ciano">Guarda la TV!</p>
    </div>
  )
}
