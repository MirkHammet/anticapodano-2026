import { Suspense, lazy, useEffect, useState } from 'react'
import { Cancello, Attesa, useSessione } from '../comune/sessione'
import { ProviderSerata, useClassifica, useSerata } from '../comune/serata'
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

function Telefono() {
  const { serata, collegato } = useSerata()
  const ora = useAdesso()
  const [pagina, setPagina] = useState<'ora' | 'missioni' | 'gadget' | 'classifica' | 'regia'>('ora')
  const { profilo } = useSessione()
  const modulo = trovaModulo(serata?.modulo)
  const missioni = useMieMissioni()
  const urgenze = missioni?.urgenze ?? 0
  const gadget = useMieiGadget()
  const novita = gadget?.chiuse.length ? 'Hai una pallina da aprire' : gadget?.ricevute.length ? 'Ti propongono uno scambio' : null
  usePresenza(profilo?.id, modulo.id)

  // Quando la regia cambia modulo, tutti i telefoni tornano su ciò che succede adesso.
  useEffect(() => setPagina('ora'), [modulo.id])

  if (!serata) return <Attesa />
  if (inFinale(serata, ora)) return <Finale serata={serata} ora={ora} />
  const Schermo = SCHERMI_OSPITE[modulo.id]
  return (
    <div className="telefono">
      <Testata pagina={{ ora: modulo.pagina, missioni: 600, gadget: 700, classifica: 200, regia: 900 }[pagina]} />
      {!collegato && <p className="avviso" role="status">Rete assente. Ci riprovo da solo...</p>}
      {urgenze > 0 && pagina !== 'missioni' && modulo.id !== 'missioni' && (
        <button className="chiamata" onClick={() => setPagina('missioni')}>Serve una tua risposta sulle missioni</button>
      )}
      {novita && pagina !== 'gadget' && modulo.musica !== 'muta' && <button className="chiamata" onClick={() => setPagina('gadget')}>{novita}</button>}
      <main>
        {pagina === 'classifica' ? <Classifica /> : pagina === 'missioni' ? <Missioni /> : pagina === 'gadget' ? <Gadget />
          : pagina === 'regia' ? <Suspense fallback={<p>Attendere, prego...</p>}><MiniRegia /></Suspense>
            : Schermo ? <Schermo /> : <Casa ora={ora} />}
      </main>
      <nav className="tasti">
        <button className="tasto-rosso" aria-pressed={pagina === 'ora'} onClick={() => setPagina('ora')}>Adesso</button>
        <button className="tasto-giallo" aria-pressed={pagina === 'missioni'} onClick={() => setPagina('missioni')}>Missione</button>
        <button aria-pressed={pagina === 'gadget'} onClick={() => setPagina('gadget')}>Gadget</button>
        <button className="tasto-verde" aria-pressed={pagina === 'classifica'} onClick={() => setPagina('classifica')}>Classifica</button>
        {profilo?.ruolo === 'staff' && <button className="tasto-blu" aria-pressed={pagina === 'regia'} onClick={() => setPagina('regia')}>Regia</button>}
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
