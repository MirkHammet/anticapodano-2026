import { cifre, mancano, useAdesso } from '../../comune/orologio'
import { Cifroni } from '../../comune/Cifroni'
import { useClassifica, useSerata } from '../../comune/serata'

export default function AttesaTv() {
  const { serata } = useSerata()
  const righe = useClassifica()
  const ora = useAdesso()
  if (!serata) return null
  const m = mancano(serata.mezzanotte, ora)
  const primi = (righe ?? []).filter((r) => r.totale > 0).slice(0, 5)
  return (
    <div className="tv-attesa">
      <p className="ciano">
        {m.totale_s === 0 ? 'È GIÀ IL FUTURO' : m.giorni ? `ALLA MEZZANOTTE ${m.giorni === 1 ? 'MANCA UN GIORNO' : `MANCANO ${m.giorni} GIORNI`} E` : 'MANCANO ALLA MEZZANOTTE'}
      </p>
      <Cifroni testo={m.totale_s === 0 ? '2000' : cifre(m)} className="giallo" />
      {primi.length > 0 && (
        <section>
          <h2 className="fascia"><span>CLASSIFICA</span><span>PUNTI</span></h2>
          <ol className="righe">
            {primi.map((r) => (
              <li key={r.profilo_id}><span className="verde">{r.posto}</span><span>{r.nome}</span><span className="giallo">{r.totale}</span></li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
