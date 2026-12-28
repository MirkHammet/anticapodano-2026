import { stileAnno, useAnni } from './motore'
import './anni.css'

export default function Tv() {
  const { stato, pagina, quante } = useAnni(true)
  if (!stato?.anno || !pagina) return <p className="ciano">Attendere, prego...</p>
  // data-stile e data-tipo sono gli agganci per la grafica: i tre aspetti hanno lo stesso contenuto.
  return (
    <section className="anni-tv" data-stile={stileAnno(stato.anno)} data-tipo={pagina.tipo} key={pagina.ordine}>
      {pagina.ordine === 0 ? (
        <div className="anni-apertura"><p className="anni-anno">{stato.anno}</p><h2>{pagina.titolo}</h2>{pagina.testo && <p>{pagina.testo}</p>}</div>
      ) : (
        <>
          {pagina.immagine && <img src={pagina.immagine} alt="" />}
          <div className="anni-testo">
            {pagina.data && <p className="ciano">{pagina.data}</p>}
            <h2>{pagina.titolo}</h2>
            <p>{pagina.testo}</p>
          </div>
          <p className="anni-numero">{pagina.ordine}/{quante}</p>
        </>
      )}
    </section>
  )
}
