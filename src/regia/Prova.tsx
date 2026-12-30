import { useState } from 'react'
import { supabase } from '../comune/supabase'
import { chiama, useDiretta } from '../comune/diretta'
import { Conferma } from './Conferma'
import { Errore, Gruppo } from './Pezzi'

type Conta = { cosa: string; vere: number; finte: number }

/** Modalità test: si prova tutto con materiale finto, e alla fine la festa torna com'era. Qui si vedono solo numeri. */
export function Prova({ accesa, orologio }: { accesa: boolean; orologio: () => void }) {
  const [errore, setErrore] = useState<string | null>(null)
  const [occupata, setOccupata] = useState(false)
  const [conta] = useDiretta(['serata'], async () => (await supabase.rpc('prova_materiale')).data as Conta[] | null, 30_000)
  const comanda = async (azione: string) => {
    setOccupata(true)
    setErrore(await chiama('prova_regia', { azione }))
    setOccupata(false)
  }
  return (
    <Gruppo titolo={`Modalità test: ${accesa ? 'accesa' : 'spenta'}`}>
      <Errore testo={errore} />
      <p>{accesa
        ? 'Squizz e missioni usano dati finti. Punti, lire e gacha di adesso si buttano quando spegni, e tornano quelli della festa.'
        : 'Accendila per provare tutto senza rovinarti le sorprese. I dati della festa vengono messi da parte e tornano quando la spegni.'}</p>
      <div className="scelte">
        {occupata ? <p>Attendere, prego...</p> : accesa ? (
          <>
            <button onClick={orologio}>Cambia l'ora</button>
            <Conferma className="pericolo" testo="Spegni il test" domanda="Butto la prova e torno alla festa?" fai={() => comanda('spegni')} />
            <Conferma testo="Ricomincia la prova da zero" domanda="Azzero punti e giochi di prova?" fai={() => comanda('azzera')} />
          </>
        ) : <Conferma className="w98-principale" testo="Accendi il test" domanda="Tutti gli schermi passano in test. Vado?" fai={() => comanda('accendi')} />}
      </div>
      {conta && <p className="nota">{accesa ? 'Dati di prova' : 'Dati della festa'}: {conta.map((c) => `${c.cosa.toLowerCase()} ${accesa ? c.finte : c.vere}`).join(', ')}.</p>}
    </Gruppo>
  )
}
