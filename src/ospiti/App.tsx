import { useEffect, useState } from 'react'
import { Cancello, Attesa, useSessione } from '../comune/sessione'
import { ProviderSerata, useClassifica, useSerata } from '../comune/serata'
import { cifre, mancano, useAdesso } from '../comune/orologio'
import { Cifroni } from '../comune/Cifroni'
import { Testata } from '../comune/Testata'
import { Finale, inFinale } from '../comune/Finale'
import { trovaModulo } from '../moduli/elenco'
import Classifica from '../moduli/classifica/Classifica'
import { SCHERMI_OSPITE } from './registro'

export default function App() {
  return (
    <Cancello>
      <ProviderSerata>
        <Telefono />
      </ProviderSerata>
    </Cancello>
  )
}

function Telefono() {
  const { serata, collegato } = useSerata()
  const ora = useAdesso()
  const [pagina, setPagina] = useState<'ora' | 'classifica'>('ora')
  const modulo = trovaModulo(serata?.modulo)

  // Quando la regia cambia modulo, tutti i telefoni tornano su ciò che succede adesso.
  useEffect(() => setPagina('ora'), [modulo.id])

  if (!serata) return <Attesa />
  if (inFinale(serata, ora)) return <Finale serata={serata} ora={ora} />
  const Schermo = SCHERMI_OSPITE[modulo.id]
  return (
    <div className="telefono">
      <Testata pagina={pagina === 'ora' ? modulo.pagina : 200} />
      {!collegato && <p className="avviso" role="status">Rete assente. Ci riprovo da solo...</p>}
      <main>{pagina === 'classifica' ? <Classifica /> : Schermo ? <Schermo /> : <Casa ora={ora} />}</main>
      <nav className="tasti">
        <button className="tasto-rosso" aria-pressed={pagina === 'ora'} onClick={() => setPagina('ora')}>Adesso</button>
        <button className="tasto-verde" aria-pressed={pagina === 'classifica'} onClick={() => setPagina('classifica')}>Classifica</button>
      </nav>
    </div>
  )
}

function Casa({ ora }: { ora: number }) {
  const { serata } = useSerata()
  const { profilo, esci } = useSessione()
  const mia = useClassifica()?.find((r) => r.profilo_id === profilo?.id)
  if (!serata || !profilo) return null
  const m = mancano(serata.mezzanotte, ora)
  return (
    <div className="casa">
      <p>Ciao <span className="giallo">{profilo.nome}</span></p>
      <p className="ciano">{m.totale_s === 0 ? 'È già il futuro' : m.giorni ? `Alla mezzanotte ${m.giorni === 1 ? 'manca un giorno' : `mancano ${m.giorni} giorni`} e` : 'Mancano alla mezzanotte'}</p>
      <Cifroni testo={m.totale_s === 0 ? '2000' : cifre(m)} className="giallo" />
      {mia && <p className="fascia"><span>I tuoi punti</span><span className="giallo">{mia.totale}</span></p>}
      <p>Quando parte un gioco, compare qui da solo.</p>
      <button className="discreto" onClick={esci}>Non sei {profilo.nome}? Esci</button>
    </div>
  )
}
