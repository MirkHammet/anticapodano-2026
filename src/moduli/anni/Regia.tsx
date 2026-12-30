import { useState } from 'react'
import { useSerata } from '../../comune/serata'
import { useComando } from '../../regia/comando'
import { Attendi, Errore, Gruppo, Scelta } from '../../regia/Pezzi'
import { AnniATempo } from '../../regia/AnniATempo'
import { Anno } from '../../regia/Serata'
import { comandaAnni, useAnni } from './motore'

export default function Regia() {
  const { serata } = useSerata()
  const { stato, pagina, prima, dopo, vai, quante, ricarica } = useAnni()
  const { comanda: cambia, errore: nonCambiato } = useComando()
  const [errore, setErrore] = useState<string | null>(null)
  if (!serata || !stato) return <Attendi />
  const inOnda = serata.modulo === 'anni' && !!pagina
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => { setErrore(await comandaAnni(azione, valori)); ricarica() }
  return (
    <>
      <Errore testo={errore ?? nonCambiato} />
      <Gruppo titolo="In TV" spiega="Le pagine dell'anno girano da sole. Fermati qui tiene quella che si vede, se avete da commentare. All'ultima pagina scegli tu cosa viene dopo.">
        <p className="regia-brano w98-incavo">{inOnda ? <><b>{stato.anno}, {pagina.ordine === 0 ? 'apertura' : `pagina ${pagina.ordine} di ${quante}`}{stato.pausa ? ', fermo' : ''}</b><span>{pagina.titolo}</span></> : <span>Non in onda</span>}</p>
        {inOnda && <div className="regia-tre">
          <button disabled={!prima} onClick={async () => setErrore(await vai(prima))}>Indietro</button>
          <button aria-pressed={stato.pausa} onClick={() => comanda('pausa', { pausa: !stato.pausa })}>{stato.pausa ? 'Riparti' : 'Fermati qui'}</button>
          <button disabled={!dopo} onClick={async () => setErrore(await vai(dopo))}>Avanti</button>
        </div>}
        {inOnda && !dopo && <p>È l'ultima pagina, ora scegli tu cosa viene dopo.</p>}
        {serata.anno ? <button className="w98-principale" onClick={() => comanda('avvia', { anno: serata.anno })}>{inOnda && stato.anno === serata.anno ? 'Rivedi' : 'Avvia'} il {serata.anno}</button>
          : <p>Prima scegli l'anno qui accanto.</p>}
        <Scelta nome="Ogni pagina dura" valori={[12, 18, 25]} attuale={stato.durata_s} fai={(v) => comanda('durata', { secondi: v })} scrivi={(v) => `${v} s`} />
      </Gruppo>
      <Anno serata={serata} comanda={cambia} />
      <AnniATempo serata={serata} comanda={cambia} />
    </>
  )
}
