import { useState } from 'react'
import { chiama } from '../../comune/diretta'
import { usePersone } from '../../comune/persone'
import { Cromo, Riquadro } from '../../comune/ps1/Ps1'
import macchina from '../../comune/ps1/scene/macchina.webp'
import { useSessione } from '../../comune/sessione'
import { esitoCorto, racconta, useLeva, useRota } from './motore'
import { Leva } from './Leva'
import { Ruota } from './Ruota'
import { Tabellone } from './Tabellone'
import './rota.css'

export default function Ospite() {
  const r = useRota()
  const { nome } = usePersone()
  const { profilo } = useSessione()
  const leva = useLeva(r?.ricarica ?? (() => undefined))
  const [errore, setErrore] = useState<string | null>(null)
  // Dopo un giro si legge l'esito; con "Giro ancora" torna la leva, e il giro parte solo tirandola.
  const [riprovo, setRiprovo] = useState<number | null>(null)
  if (!r || !profilo) return <section className="ps1 ps1-telefono rota-telefono"><p>Attendere, prego...</p></section>
  const { fase, turno, giro, stato } = r
  const mioTurno = turno?.aperto && turno.profilo_id === profilo.id
  const mioGiro = giro?.profilo_id === profilo.id
  const com = giro && fase !== 'gira' ? racconta(r, nome) : null
  const possoTirare = (mioTurno && r.puoGirare) || r.puoLibera
  const ancora = mioTurno && giro && riprovo !== giro.id
  const male = (giro?.valore ?? 0) < 0 || giro?.esito === 'niente'
  const vinto = com && giro!.esito === 'gadget'

  return (
    <section className="ps1 ps1-telefono rota-telefono">
      <Tabellone righe={['RUOTA DEL', 'BUCIO DE CULO']} />
      {possoTirare && !ancora ? <Leva attiva={!leva.invio} tira={leva.tira} />
        : vinto ? <div className="rota-scena"><img src={macchina} alt="" /></div>
          : com ? <div className="rota-scena"><Tabellone key={giro!.id} righe={[esitoCorto(giro!)]} tinta={male ? '#c00820' : '#0a6a2a'} /></div>
            : <div className="rota-scena"><Ruota spicchi={r.spicchi} serie={r.serie} libera={giro ? turno!.libera : stato.libera} giro={giro} /></div>}
      {fase === 'gira' && <Riquadro><Cromo>{mioGiro ? 'Gira! Guarda la TV' : `Gira ${nome(giro!.profilo_id)}`}</Cromo></Riquadro>}
      {com && !r.puoLibera && !(possoTirare && !ancora) && <Riquadro tinta={male ? 'rosso' : 'blu'}><Cromo>{vinto && mioGiro ? 'Hai vinto un gacha!' : com.titolo}</Cromo><p>{com.testo}</p></Riquadro>}
      {possoTirare && !ancora && (
        <Riquadro>
          <Cromo>{mioTurno ? 'Tocca a te!' : 'Ruota libera'}</Cromo>
          <p>{mioTurno ? 'Giri finché non esce un gacha, o finché non te ne vai.' : com ? `${com.titolo}. Gira chi vuole, senza gacha in palio.` : 'Gira chi vuole, senza gacha in palio.'}</p>
        </Riquadro>
      )}
      {!possoTirare && fase === 'tocca' && <Riquadro><Cromo>Tocca a {nome(turno!.profilo_id)}</Cromo></Riquadro>}
      {fase === 'vuota' && !stato.libera && <Riquadro><p>{turno?.lasciato ? `${nome(turno.profilo_id)} si ritira` : 'Nessuno di turno. Per ora.'}</p></Riquadro>}
      {possoTirare && (
        <div className="rota-tasti">
          <button className="rosso grande" disabled={leva.invio} onClick={() => (ancora ? setRiprovo(giro.id) : leva.tira(0.5))}>{ancora ? 'Giro ancora' : 'Tira la leva'}</button>
          {mioTurno && <button disabled={leva.invio} onClick={async () => { setErrore(await chiama('rota_lascia')); r.ricarica() }}>{giro ? 'Mi fermo qui' : 'Passo, non gioco'}</button>}
        </div>
      )}
      {(errore ?? leva.errore) && <p className="rota-errore" role="alert">{errore ?? leva.errore}</p>}
    </section>
  )
}
