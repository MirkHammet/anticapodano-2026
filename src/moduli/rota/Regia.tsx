import { useState } from 'react'
import { chiama } from '../../comune/diretta'
import { usePersone } from '../../comune/persone'
import { useSerata } from '../../comune/serata'
import { Conferma } from '../../regia/Conferma'
import { racconta, useRota } from './motore'

const FASI = { vuota: 'nessuno di turno', tocca: 'aspetta la leva', gira: 'sta girando', esito: 'esito in TV' }

export default function Regia() {
  const r = useRota()
  const { persone, nome } = usePersone()
  const { serata } = useSerata()
  const [errore, setErrore] = useState<string | null>(null)
  if (!r || !serata) return <p>Attendere, prego...</p>
  const { turno, giro, fase, stato } = r
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    setErrore(await chiama('rota_regia', { azione, valori }))
    r.ricarica()
  }
  const com = giro && fase !== 'gira' ? racconta(r, nome) : null
  return (
    <>
      <h2 className="fascia"><span>RUOTA DEL BUCIO DE CULO</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <p>{turno?.aperto || giro ? `${nome(turno!.profilo_id)}: ${FASI[fase]}` : 'Nessuno di turno'}{com && `. ${com.titolo.replace(/!$/, '')}${com.testo && `: ${com.testo}`}`}</p>
      <div className="scelte">
        {serata.anno && serata.anno > 1989 && !turno?.aperto && <button className="tasto-verde" onClick={() => comanda('turno', { anno: serata.anno })}>Gira l'ultimo del {serata.anno}</button>}
        {r.puoGirare && <button onClick={() => comanda('gira')}>Tira la leva al posto suo</button>}
        {turno?.aperto && <button onClick={() => comanda('chiudi')}>Chiudi il turno</button>}
        {com && giro!.testo && <button onClick={() => comanda('altra_penitenza', { giro: giro!.id })}>Altra penitenza</button>}
        {com && <Conferma testo="Annulla il giro" domanda="Tolgo punti e premio di questo giro?" fai={() => comanda('annulla', { giro: giro!.id })} />}
      </div>
      <p>Oppure scegli chi gira. Al massimo {stato.max_premi} premi a testa.</p>
      <div className="scelte">
        {persone.map((p) => <button key={p.id} onClick={() => comanda('turno', { anno: serata.anno, profilo_id: p.id })}>{p.nome}</button>)}
      </div>
      <label className="spunta">
        <input type="checkbox" checked={stato.libera} onChange={(e) => comanda('libera', { attiva: e.target.checked })} />
        Ruota libera: gira chi vuole, senza gadget
      </label>
    </>
  )
}
