import { useState } from 'react'
import { useSessione } from '../comune/sessione'
import { mancano } from '../comune/orologio'
import { useBicchieri } from '../comune/bicchieri'
import type { Serata } from '../comune/tipi'
import { Blocchi, Finestra, Icona, Led, due } from '../comune/win98/Win98'
import { Flute } from './Flute'
import './finale.css'

/** L'ultimo minuto sul telefono: il Millennium Bug si risolve riempiendo il bicchiere. */
export function Finale({ serata, ora }: { serata: Serata; ora: number }) {
  const { profilo } = useSessione()
  const { totale_s } = mancano(serata.mezzanotte, ora)
  const { riempi } = useBicchieri(profilo?.id)
  const [pieno, setPieno] = useState(false)
  const cambia = (si: boolean) => { setPieno(si); if (si) riempi() }
  return (
    <div className="finale telefono w98 w98-scrivania">
      {serata.prova && <p className="in-prova">MODALITÀ TEST</p>}
      <main><div className="w98-mezzo">
        {totale_s === 0 ? (
          <Finestra titolo="Anno nuovo" icona="bicchiere" avviso chiudi={false}>
            <div className="fi-testa"><Icona nome="ok" lato={64} /><div><b>BUON ANNO!</b><p>Copia dell'anno completata.</p></div></div>
            <div className="w98-incavo fi-anno"><Flute pieno /><div><Led testo="2000" alto={66} verde /><Icona nome="faccina_cool" lato={104} /></div></div>
            <p>Il computer è sopravvissuto. Metti giù il telefono e brinda.</p>
            <Blocchi resta={1} quanti={14} />
          </Finestra>
        ) : (
          <Finestra titolo="Millennium Bug" icona={pieno ? 'bicchiere' : 'errore'} avviso chiudi={false}>
            <div className="fi-testa">
              <Icona nome={pieno ? 'ok' : 'errore'} lato={64} />
              <div><b>{pieno ? 'Risolto!' : 'Errore grave'}</b><p>{pieno ? 'Il bicchiere è pieno.' : 'Il bicchiere risulta vuoto.'}</p></div>
            </div>
            <div className="w98-incavo fi-anno">
              <Flute pieno={pieno} />
              <div><p>{pieno ? 'Respira. Mancano' : 'Fine del millennio tra'}</p><span className="cifroni" role="img" aria-label={String(totale_s)}><Led testo={due(totale_s)} alto={96} verde={pieno} /></span></div>
            </div>
            <p className="fi-testo">{pieno ? 'L\'anno è al sicuro, i dati pure. Resta solo da tenere il bicchiere dritto.'
              : 'BICCHIERE.EXE ha causato un errore nel modulo ALCOL.DLL. Per evitare la perdita dell\'anno, riempire subito il bicchiere.'}</p>
            {pieno ? <><p>Anno nuovo: copia in corso</p><Blocchi resta={1 - totale_s / 60} quanti={14} /><button onClick={() => cambia(false)}>L'ho già bevuto</button></>
              : <button className="w98-principale" onClick={() => cambia(true)}>Ora è pieno!</button>}
          </Finestra>
        )}
      </div></main>
    </div>
  )
}
