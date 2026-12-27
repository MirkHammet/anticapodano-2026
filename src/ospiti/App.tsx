import { Suspense, lazy, useEffect, useState } from 'react'
import { Cancello, Attesa, useSessione } from '../comune/sessione'
import { ProviderSerata, useSerata } from '../comune/serata'
import { useFacce } from '../comune/facce'
import { cifre, mancano, useAdesso } from '../comune/orologio'
import { Cifroni } from '../comune/Cifroni'
import { Testata } from '../comune/Testata'
import { Finale, inFinale } from '../comune/Finale'
import { trovaModulo } from '../moduli/elenco'
import Classifica from '../moduli/classifica/Classifica'
import Missioni from '../moduli/missioni/Ospite'
import { useMieMissioni } from '../moduli/missioni/motore'
import Gadget from '../moduli/gadget/Ospite'
import { useMieiGadget } from '../moduli/gadget/motore'
import { SCHERMI_OSPITE } from './registro'
import { usePresenza } from './presenza'
import { Conto } from './Conto'
import Faccia from './Faccia'

// Si scarica solo sul telefono di chi ha il ruolo di regia.
const MiniRegia = lazy(() => import('../regia/Mini'))

export default function App() {
  return (
    <Cancello>
      <ProviderSerata>
        <Telefono />
      </ProviderSerata>
    </Cancello>
  )
}

type Pagina = 'ora' | 'missioni' | 'gadget' | 'classifica' | 'faccia' | 'regia'

function Telefono() {
  const { serata, collegato } = useSerata()
  const ora = useAdesso()
  const [pagina, setPagina] = useState<Pagina>('ora')
  const [start, setStart] = useState(false)
  const { profilo, esci } = useSessione()
  const modulo = trovaModulo(serata?.modulo)
  const missioni = useMieMissioni()
  const urgenze = missioni?.urgenze ?? 0
  const gadget = useMieiGadget()
  const novita = gadget?.chiuse.length ? 'Hai un gacha da aprire' : gadget?.ricevute.length ? 'Ti propongono uno scambio' : null
  usePresenza(profilo?.id, modulo.id)

  // Quando la regia cambia modulo, tutti i telefoni tornano su ciò che succede adesso.
  useEffect(() => { setPagina('ora'); setStart(false) }, [modulo.id])

  if (!serata) return <Attesa />
  if (inFinale(serata, ora)) return <Finale serata={serata} ora={ora} />
  const Schermo = SCHERMI_OSPITE[modulo.id]
  const vai = (p: Pagina) => { setPagina(p); setStart(false) }
  return (
    <div className="telefono">
      <Testata pagina={{ ora: modulo.pagina, missioni: 600, gadget: 700, classifica: 200, faccia: 800, regia: 900 }[pagina]} />
      {profilo && <Conto chi={profilo.id} />}
      {!collegato && <p className="avviso" role="status">Rete assente. Ci riprovo da solo...</p>}
      {urgenze > 0 && pagina !== 'missioni' && modulo.id !== 'missioni' && (
        <button className="chiamata" onClick={() => setPagina('missioni')}>Serve una tua risposta sulle missioni</button>
      )}
      {novita && pagina !== 'gadget' && modulo.musica !== 'muta' && <button className="chiamata" onClick={() => setPagina('gadget')}>{novita}</button>}
      <main>
        {pagina === 'classifica' ? <Classifica /> : pagina === 'missioni' ? <Missioni /> : pagina === 'gadget' ? <Gadget /> : pagina === 'faccia' ? <Faccia />
          : pagina === 'regia' ? <Suspense fallback={<p>Attendere, prego...</p>}><MiniRegia /></Suspense>
            : Schermo ? <Schermo /> : <Casa ora={ora} apriFaccia={() => vai('faccia')} />}
      </main>
      {start && (
        <div className="start" role="menu" aria-label="Menu Start">
          <button role="menuitem" onClick={() => vai('ora')}>Cosa succede adesso</button>
          <button role="menuitem" onClick={() => vai('missioni')}>Le mie missioni</button>
          <button role="menuitem" onClick={() => vai('gadget')}>I miei gacha</button>
          <button role="menuitem" onClick={() => vai('classifica')}>Classifica</button>
          <button role="menuitem" onClick={() => vai('faccia')}>La mia faccia</button>
          {profilo?.ruolo === 'staff' && <button role="menuitem" onClick={() => vai('regia')}>Regia</button>}
          <button role="menuitem" onClick={esci}>Esci, non sono {profilo?.nome}</button>
        </div>
      )}
      <nav className="tasti">
        <button className="tasto-blu" aria-expanded={start} onClick={() => setStart(!start)}>Start</button>
        <button className="tasto-rosso" aria-pressed={pagina === 'ora'} onClick={() => vai('ora')}>Adesso</button>
        <button className="tasto-giallo" aria-pressed={pagina === 'missioni'} onClick={() => vai('missioni')}>Missione</button>
        <button aria-pressed={pagina === 'gadget'} onClick={() => vai('gadget')}>Gacha</button>
        <button className="tasto-verde" aria-pressed={pagina === 'classifica'} onClick={() => vai('classifica')}>Classifica</button>
      </nav>
    </div>
  )
}

function Casa({ ora, apriFaccia }: { ora: number; apriFaccia: () => void }) {
  const { serata } = useSerata()
  const { profilo } = useSessione()
  const facce = useFacce(profilo?.id)
  if (!serata || !profilo) return null
  const m = mancano(serata.mezzanotte, ora)
  return (
    <div className="casa">
      <p>Ciao <span className="giallo">{profilo.nome}</span></p>
      <p className="ciano">{m.totale_s === 0 ? 'È già il futuro' : m.giorni ? `Alla mezzanotte ${m.giorni === 1 ? 'manca un giorno' : `mancano ${m.giorni} giorni`} e` : 'Mancano alla mezzanotte'}</p>
      <Cifroni testo={m.totale_s === 0 ? '2000' : cifre(m)} className="giallo" />
      {facce && !facce[profilo.id] && <button className="tasto-giallo" onClick={apriFaccia}>Metti la tua faccia più brutta</button>}
      <p>Quando parte un gioco, compare qui da solo.</p>
    </div>
  )
}
