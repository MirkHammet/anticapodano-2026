import { Suspense, lazy, useEffect, useState } from 'react'
import { Cancello, Attesa, useSessione } from '../comune/sessione'
import { ProviderSerata, useSerata } from '../comune/serata'
import { useAdesso } from '../comune/orologio'
import { Icona } from '../comune/win98/Win98'
import { inFinale } from '../comune/finale'
import { trovaModulo } from '../moduli/elenco'
import Classifica from '../moduli/classifica/Classifica'
import Missioni from '../moduli/missioni/Ospite'
import { useMieMissioni } from '../moduli/missioni/motore'
import Gadget from '../moduli/gadget/Ospite'
import { useMieiGadget } from '../moduli/gadget/motore'
import { SCHERMI_FATTI, SCHERMI_OSPITE } from './registro'
import { usePresenza } from './presenza'
import { Barra, useVoci, type Pagina } from './Barra'
import { Casa } from './Casa'
import { useConto } from './Conto'
import Faccia from './Faccia'
import { Finale } from './Finale'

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

/** Icona del gioco in onda, nella barra e nella casa. */
const ICONE: Record<string, string> = { squizz: 'punto', classifica: 'coppa', anni: 'tv', icone: 'spada', rota: 'ruota', asta: 'martello', missioni: 'busta' }

function Telefono() {
  const { serata, collegato } = useSerata()
  const ora = useAdesso()
  const [pagina, setPagina] = useState<Pagina>('ora')
  const [start, setStart] = useState(false)
  const { profilo } = useSessione()
  const modulo = trovaModulo(serata?.modulo)
  const missioni = useMieMissioni()
  const urgenze = missioni?.urgenze ?? 0
  const gadget = useMieiGadget()
  const novita = gadget?.chiuse.length ? 'Hai un gacha da aprire' : gadget?.ricevute.length ? 'Ti propongono uno scambio' : null
  const voci = useVoci(urgenze, (gadget?.chiuse.length ?? 0) + (gadget?.ricevute.length ?? 0))
  const conto = useConto(profilo?.id)
  usePresenza(profilo?.id, modulo.id)

  // Quando la regia cambia modulo, tutti i telefoni tornano su ciò che succede adesso.
  useEffect(() => { setPagina('ora'); setStart(false) }, [modulo.id])

  if (!serata) return <Attesa />
  if (inFinale(serata, ora)) return <Finale serata={serata} ora={ora} />
  const Schermo = SCHERMI_OSPITE[modulo.id]
  const adesso = Schermo ? { nome: modulo.nome, icona: ICONE[modulo.id] ?? 'punto' } : null
  const mostra: Pagina = pagina === 'ora' && !Schermo ? 'casa' : pagina
  const vai = (p: Pagina) => { setPagina(p); setStart(false) }
  const fatto = mostra === 'casa' || mostra === 'classifica' || mostra === 'missioni' || mostra === 'faccia' || (mostra === 'ora' && SCHERMI_FATTI.has(modulo.id))
  return (
    <div className="telefono w98 w98-scrivania">
      {serata.prova && <p className="in-prova">MODALITÀ TEST</p>}
      {!collegato && <p className="avviso" role="status"><Icona nome="attenzione" />Rete assente. Ci riprovo da solo...</p>}
      {urgenze > 0 && mostra !== 'missioni' && modulo.id !== 'missioni' && (
        <button className="chiamata" onClick={() => vai('missioni')}><Icona nome="busta" />Serve una tua risposta sulle missioni</button>
      )}
      {novita && mostra !== 'gadget' && modulo.musica !== 'muta' && <button className="chiamata" onClick={() => vai('gadget')}><Icona nome="pallina" />{novita}</button>}
      <main className={fatto ? '' : 'provvisorio'}>
        {mostra === 'classifica' ? <Classifica /> : mostra === 'missioni' ? <Missioni /> : mostra === 'gadget' ? <Gadget /> : mostra === 'faccia' ? <Faccia />
          : mostra === 'regia' ? <Suspense fallback={<p>Attendere, prego...</p>}><MiniRegia /></Suspense>
            : mostra === 'ora' && Schermo ? <Schermo /> : <Casa ora={ora} vai={vai} voci={voci} conto={conto} adesso={adesso} />}
      </main>
      <Barra pagina={mostra} adesso={adesso} aperto={start} setAperto={setStart} vai={vai} voci={voci} conto={conto} />
    </div>
  )
}
