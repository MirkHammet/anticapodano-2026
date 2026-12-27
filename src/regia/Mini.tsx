import { useSerata } from '../comune/serata'
import { useComando } from './comando'
import { Musica } from './Musica'
import { Annuncio, InOnda } from './Serata'
import './regia.css'

/** Regia tascabile, sul telefono di chi ha il ruolo: solo i comandi che servono quando il tablet è lontano. */
export default function Mini() {
  const { serata } = useSerata()
  const { comanda, errore } = useComando()
  if (!serata) return null
  return (
    <div className="mini-regia">
      {errore && <p className="errore" role="alert">{errore}</p>}
      <Musica breve />
      <InOnda serata={serata} comanda={comanda} />
      <Annuncio serata={serata} comanda={comanda} />
    </div>
  )
}
