import { useState } from 'react'
import { chiama } from '../../comune/diretta'
import { usePersone } from '../../comune/persone'
import { useSessione } from '../../comune/sessione'
import { racconta, useLeva, useRota } from './motore'
import { Leva } from './Leva'
import './rota.css'

export default function Ospite() {
  const r = useRota()
  const { nome } = usePersone()
  const { profilo } = useSessione()
  const leva = useLeva(r?.ricarica ?? (() => undefined))
  const [errore, setErrore] = useState<string | null>(null)
  if (!r || !profilo) return <p className="ciano">Attendere, prego...</p>
  const { fase, turno, giro, stato } = r
  const mioTurno = turno?.aperto && turno.profilo_id === profilo.id
  const mioGiro = giro?.profilo_id === profilo.id
  const com = giro && fase !== 'gira' ? racconta(r, nome) : null
  const possoTirare = (mioTurno && r.puoGirare) || r.puoLibera

  return (
    <section className="rota-telefono">
      <h2 className="fascia"><span>BUCIO DE CULO</span>{mioTurno && <span>giro {(giro?.numero ?? 0) + 1}</span>}</h2>
      {fase === 'gira' && <p className="giallo rota-nome">{mioGiro ? 'Gira! Guarda la TV' : `Gira ${nome(giro!.profilo_id)}`}</p>}
      {com && <div className="rota-esito"><p className="giallo rota-nome">{com.titolo}</p><p>{com.testo}</p></div>}
      {possoTirare && (
        <>
          <p className="ciano">{mioTurno ? (giro ? 'Giri ancora o te ne vai? Può solo andare meglio. O peggio.' : 'Tocca a te. Giri finché non esce un gadget, o finché non te ne vai.') : 'Ruota libera: gira chi vuole, senza gadget in palio.'}</p>
          <Leva attiva={!leva.invio} tira={leva.tira} />
          {mioTurno && <button disabled={leva.invio} onClick={async () => { setErrore(await chiama('rota_lascia')); r.ricarica() }}>{giro ? 'Mi fermo qui' : 'Passo, non gioco'}</button>}
        </>
      )}
      {!possoTirare && fase === 'tocca' && <p>Tocca a <span className="giallo">{nome(turno!.profilo_id)}</span></p>}
      {fase === 'vuota' && !stato.libera && <p>Nessuno di turno. Per ora.</p>}
      {(errore ?? leva.errore) && <p className="errore" role="alert">{errore ?? leva.errore}</p>}
    </section>
  )
}
