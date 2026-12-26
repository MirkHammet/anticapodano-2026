import { useClassifica } from '../../comune/serata'
import { useSessione } from '../../comune/sessione'

export default function Classifica() {
  const righe = useClassifica()
  const { profilo } = useSessione()
  if (!righe) return <p className="ciano">Attendere, prego...</p>
  return (
    <section className="classifica">
      <h2 className="fascia"><span>CLASSIFICA</span><span>PUNTI</span></h2>
      <ol className="righe">
        {righe.map((r) => (
          <li key={r.profilo_id} className={r.profilo_id === profilo?.id ? 'io' : ''}>
            <span className="verde">{r.posto}</span><span>{r.nome}</span><span className="giallo">{r.totale}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
