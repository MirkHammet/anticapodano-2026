import { useState } from 'react'
import { useSerata } from '../../comune/serata'
import { comandaAnni, useAnni } from './motore'

export default function Regia() {
  const { serata } = useSerata()
  const { stato, pagina, prima, dopo, vai, quante, ricarica } = useAnni()
  const [errore, setErrore] = useState<string | null>(null)
  if (!serata || !stato) return <p>Attendere, prego...</p>
  const inOnda = serata.modulo === 'anni' && !!pagina
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => { setErrore(await comandaAnni(azione, valori)); ricarica() }
  return (
    <>
      <h2 className="fascia"><span>L'ANNO IN TV</span><span>{inOnda ? `${stato.anno}, ${pagina.ordine === 0 ? 'apertura' : `pagina ${pagina.ordine} di ${quante}`}${stato.pausa ? ', fermo' : ''}` : 'non in onda'}</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <div className="scelte">
        {serata.anno ? <button className="tasto-verde" onClick={() => comanda('avvia', { anno: serata.anno })}>{inOnda && stato.anno === serata.anno ? 'Rivedi' : 'Avvia'} il {serata.anno}</button>
          : <p>Prima scegli l'anno nella scheda Serata.</p>}
        {inOnda && <>
          <button disabled={!prima} onClick={async () => setErrore(await vai(prima))}>Indietro</button>
          <button onClick={() => comanda('pausa', { pausa: !stato.pausa })}>{stato.pausa ? 'Riparti' : 'Fermati qui'}</button>
          <button disabled={!dopo} onClick={async () => setErrore(await vai(dopo))}>Avanti</button>
        </>}
      </div>
      {inOnda && <p>In TV: <span className="giallo">{pagina.titolo}</span>{!dopo && '. È l\'ultima pagina, ora scegli tu cosa viene dopo.'}</p>}
      <p>Quanto dura ogni pagina:</p>
      <div className="scelte">
        {[12, 18, 25].map((s) => <button key={s} className={s === stato.durata_s ? 'tasto-giallo' : ''} aria-pressed={s === stato.durata_s} onClick={() => comanda('durata', { secondi: s })}>{s} s</button>)}
      </div>
    </>
  )
}
