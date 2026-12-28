import { useState } from 'react'
import { supabase } from '../comune/supabase'
import { chiama, useDiretta } from '../comune/diretta'
import { Conferma } from './Conferma'

type Conta = { cosa: string; vere: number; finte: number }

/** Modalità test: si prova tutto con materiale finto, e alla fine la festa torna com'era. Qui si vedono solo numeri. */
export function Prova({ accesa }: { accesa: boolean }) {
  const [errore, setErrore] = useState<string | null>(null)
  const [occupata, setOccupata] = useState(false)
  const [conta] = useDiretta(['serata'], async () => (await supabase.rpc('prova_materiale')).data as Conta[] | null, 30_000)
  const comanda = async (azione: string) => {
    setOccupata(true)
    setErrore(await chiama('prova_regia', { azione }))
    setOccupata(false)
  }
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>MODALITÀ TEST</span><span>{accesa ? 'accesa' : 'spenta'}</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <p>{accesa
        ? 'Squizz, missioni e icone usano dati finti. Punti, lire e gacha di adesso si buttano quando spegni, e tornano quelli della festa.'
        : 'Accendila per provare tutto senza rovinarti le sorprese. I dati della festa vengono messi da parte e tornano quando la spegni.'}</p>
      <div className="scelte">
        {occupata ? <p>Attendere, prego...</p> : accesa ? (
          <>
            <Conferma className="tasto-rosso" testo="Spegni il test" domanda="Butto la prova e torno alla festa?" fai={() => comanda('spegni')} />
            <Conferma testo="Ricomincia la prova da zero" domanda="Azzero punti e giochi di prova?" fai={() => comanda('azzera')} />
          </>
        ) : <Conferma className="tasto-giallo" testo="Accendi il test" domanda="Tutti gli schermi passano in test. Vado?" fai={() => comanda('accendi')} />}
      </div>
      {conta && <p className="nota">{accesa ? 'Dati di prova' : 'Dati della festa'}: {conta.map((c) => `${c.cosa.toLowerCase()} ${accesa ? c.finte : c.vere}`).join(', ')}.</p>}
    </section>
  )
}
