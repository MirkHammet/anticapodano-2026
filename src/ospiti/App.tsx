import { Suspense, lazy, useEffect, useState } from 'react'
import { Cancello, Attesa, useSessione } from '../comune/sessione'
import { ProviderSerata, useSerata } from '../comune/serata'
import { useSchermoSveglio } from '../comune/schermoSveglio'
import { useRegistro } from '../comune/diagnosi'
import { useAdesso } from '../comune/orologio'
import { Icona, Uscita } from '../comune/win98/Win98'
import { inFinale } from '../comune/finale'
import { trovaModulo } from '../moduli/elenco'
import Classifica from '../moduli/classifica/Classifica'
import Missioni from '../moduli/missioni/Ospite'
import { useMieMissioni } from '../moduli/missioni/motore'
import Gadget from '../moduli/gadget/Ospite'
import { useMieiGadget } from '../moduli/gadget/motore'
import Tombola from '../moduli/tombola/Ospite'
import { useCartellaMia, useMiaTombola } from '../moduli/tombola/motore'
import { SCHERMI_OSPITE } from './registro'
import { usePresenza } from './presenza'
import { Barra, useVoci, type Pagina } from './Barra'
import { Casa } from './Casa'
import { ComeSiVince } from './ComeSiVince'
import { Lire } from './Lire'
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
const ICONE: Record<string, string> = { squizz: 'punto', classifica: 'coppa', anni: 'tv', rota: 'ruota', asta: 'martello', fotten: 'pad', missioni: 'busta', tombola: 'tombola' }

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
  useCartellaMia()
  const tombola = useMiaTombola()
  const caselle = tombola?.nuove.length ?? 0
  const tombolata = tombola?.vinti.length ? 'Tombola: hai vinto qualcosa!' : caselle === 1 ? `Tombola: ${tombola!.nuove[0].coperta ? 'si è scoperta' : 'segnata'} una casella` : caselle ? `Tombola: ${caselle} caselle segnate` : null
  const voci = useVoci(urgenze, (gadget?.chiuse.length ?? 0) + (gadget?.ricevute.length ?? 0), caselle || (tombola?.vinti.length ?? 0))
  const conto = useConto(profilo?.id)
  usePresenza(profilo?.id, modulo.id)
  useSchermoSveglio()
  useRegistro(profilo?.id, 'telefono')

  // Quando la regia cambia modulo, tutti i telefoni tornano su ciò che succede adesso.
  useEffect(() => { setPagina('ora'); setStart(false) }, [modulo.id])

  if (!serata) return <Attesa />
  if (inFinale(serata, ora)) return <Finale serata={serata} ora={ora} />
  const Schermo = SCHERMI_OSPITE[modulo.id]
  const adesso = Schermo ? { nome: modulo.nome, icona: ICONE[modulo.id] ?? 'punto' } : null
  const mostra: Pagina = pagina === 'ora' && !Schermo ? 'casa' : pagina
  const striscia = urgenze > 0 && mostra !== 'missioni' && modulo.id !== 'missioni'
  const vai = (p: Pagina) => { setPagina(p); setStart(false) }
  const alDesktop = () => vai('casa')
  return (
    <div className="telefono w98 w98-scrivania">
      {serata.prova && <p className="in-prova">MODALITÀ TEST</p>}
      {!collegato && <p className="avviso" role="status"><Icona nome="attenzione" />Rete assente. Ci riprovo da solo...</p>}
      {striscia && (
        <button className="chiamata" onClick={() => vai('missioni')}><Icona nome="busta" />Serve una tua risposta sulle missioni</button>
      )}
      {novita && mostra !== 'gadget' && modulo.musica !== 'muta' && <button className="chiamata" onClick={() => vai('gadget')}><Icona nome="pallina" />{novita}</button>}
      {/* Una striscia di troppo coprirebbe il gioco: la tombola aspetta che le altre se ne vadano. */}
      {tombolata && !striscia && !novita && mostra !== 'tombola' && !(mostra === 'ora' && modulo.id === 'tombola') && modulo.musica !== 'muta' && <button className="chiamata" onClick={() => vai('tombola')}><Icona nome="tombola" />{tombolata}</button>}
      <main><Uscita.Provider value={alDesktop}>
        {mostra === 'classifica' ? <Classifica /> : mostra === 'missioni' ? <Missioni /> : mostra === 'gadget' ? <Gadget /> : mostra === 'tombola' ? <Tombola /> : mostra === 'faccia' ? <Faccia /> : mostra === 'vince' ? <ComeSiVince /> : mostra === 'lire' ? <Lire conto={conto} />
          : mostra === 'regia' ? <Suspense fallback={<p>Attendere, prego...</p>}><MiniRegia /></Suspense>
            : mostra === 'ora' && Schermo ? <Schermo /> : <Casa ora={ora} vai={vai} voci={voci} conto={conto} adesso={adesso} />}
      </Uscita.Provider></main>
      <Barra pagina={mostra} adesso={adesso} aperto={start} setAperto={setStart} vai={vai} voci={voci} conto={conto} />
    </div>
  )
}
