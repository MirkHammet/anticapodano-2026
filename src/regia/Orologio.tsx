import { useState } from 'react'
import { supabase } from '../comune/supabase'
import { eventiATempo } from '../comune/finale'
import { cifre, dataItaliana, mancano, oraItaliana, oraVera, useAdesso } from '../comune/orologio'
import { serataCambiata } from '../comune/serata'
import type { Serata } from '../comune/tipi'
import { Errore, Gruppo } from './Pezzi'

/** Le scorciatoie arrivano un attimo prima, il tempo di alzare gli occhi. */
const ANTICIPO_S = 10

/** Come lo vuole il campo data e ora del browser, in ora italiana. */
const perCampo = (ora: number) => new Date(ora).toLocaleString('sv-SE', { timeZone: 'Europe/Rome' }).replace(' ', 'T')

/** Orologio di prova, solo in modalità test: TV, telefoni, regia e database si spostano insieme. Il server rifiuta tutto se il test è spento. */
export function Orologio({ serata }: { serata: Serata }) {
  const ora = useAdesso()
  const [quando, setQuando] = useState(() => perCampo(ora))
  const [errore, setErrore] = useState<string | null>(null)
  const [occupato, setOccupato] = useState(false)
  const simulata = serata.ora_scarto_ms !== 0
  const mezzanotte = Date.parse(serata.mezzanotte)
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    setOccupato(true)
    const { data, error } = await supabase.rpc('orologio_regia', { azione, valori }).abortSignal(AbortSignal.timeout(6_000))
    setOccupato(false)
    // P0001 = messaggio scritto da noi nel database.
    setErrore(!error ? null : error.code === 'P0001' ? error.message : 'Comando non arrivato. Riprova.')
    if (data) serataCambiata(data as Serata)
  }
  const m = mancano(serata.mezzanotte, ora)
  return (
    <>
      <Errore testo={errore} />
      <Gruppo titolo={`Ora ${simulata ? 'simulata' : 'vera'}`} className="regia-orologio" spiega="Vale per TV, telefoni, regia e giochi, e scorre da lì. I giochi in corso non perdono secondi: cambia solo quanto manca alla mezzanotte.">
        <b className="regia-annone">{oraItaliana(ora, true)}</b>
        <p>{dataItaliana(ora)}. {ora < mezzanotte ? `Mancano ${m.giorni ? `${m.giorni}g ` : ''}${cifre(m)}` : 'Mezzanotte passata'}</p>
        {simulata && <p className="nota">Ora vera: {dataItaliana(oraVera())}, {oraItaliana(oraVera(), true)}</p>}
        <form className="riga" onSubmit={(e) => { e.preventDefault(); comanda('imposta', { quando }) }}>
          <input type="datetime-local" step={1} required value={quando} onChange={(e) => setQuando(e.target.value)} aria-label="Data e ora da simulare" />
          <button className="w98-principale" disabled={occupato}>Imposta</button>
        </form>
        <button disabled={occupato || !simulata} onClick={() => comanda('vera')}>Torna all'ora vera</button>
      </Gruppo>
      <Gruppo titolo={`Salta a ${ANTICIPO_S} secondi prima di`} spiega="Avanti o indietro, quante volte vuoi: tornando indietro ciò che era già comparso ricompare.">
        <div className="regia-salti">
          {eventiATempo(serata, ora).map((e) => (
            <button key={e.nome} disabled={occupato} onClick={() => comanda('salta', { secondi: e.secondi - ANTICIPO_S })}>{e.nome}<small>{oraItaliana(mezzanotte + e.secondi * 1000, true)}</small></button>
          ))}
        </div>
      </Gruppo>
    </>
  )
}
