import { useAnniATempo } from '../comune/anniATempo'
import { useSerata } from '../comune/serata'
import { useComando } from './comando'
import { AnnoInArrivo } from './AnniATempo'
import { Musica } from './Musica'
import { Annuncio, InOnda } from './Serata'
import { DaConsegnare, useCoda } from './Coda'
import { Errore } from './Pezzi'
import { MedicoBreve } from './Medico'
import { DaConfermare } from '../moduli/tombola/Regia'
import './regia.css'

/** Regia tascabile, sul telefono di chi ha il ruolo: solo i comandi che servono quando il tablet è lontano. */
export default function Mini() {
  const { serata } = useSerata()
  const { comanda, errore } = useComando()
  const coda = useCoda()
  const anni = useAnniATempo()
  if (!serata) return null
  return (
    <div className="regia mini-regia">
      <Errore testo={errore} />
      <AnnoInArrivo coda={anni?.coda ?? []} />
      <DaConsegnare coda={coda} />
      <DaConfermare breve />
      <Musica breve />
      <InOnda serata={serata} comanda={comanda} />
      <Annuncio serata={serata} comanda={comanda} />
      <MedicoBreve />
    </div>
  )
}
