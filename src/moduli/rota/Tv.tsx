import { useFacce } from '../../comune/facce'
import { Figura } from '../../comune/figura/Figura'
import { usePersone } from '../../comune/persone'
import { useEffetto } from '../../comune/suono'
import { Cromo, Riquadro } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import sipario from '../../comune/ps1/scene/sipario.webp'
import { esitoCorto, racconta, useRota, type Giro } from './motore'
import { Ruota } from './Ruota'
import { Tabellone } from './Tabellone'
import { useDiceInGioco } from '../../tv/occupata'
import './rota.css'

const perde = (g: Giro) => (g.valore ?? 0) < 0 || g.esito === 'niente'

export default function Tv() {
  const r = useRota()
  const { nome } = usePersone()
  const facce = useFacce()
  const fermo = r && r.fase === 'esito' ? r.giro : null
  useEffetto(r ? fermo && fermo.id : undefined, () => (fermo!.esito === 'gadget' ? 'jackpot' : perde(fermo!) ? 'male' : 'bene'))
  useDiceInGioco(r?.fase === 'gira')
  if (!r) return <SchermoPs1 fondale={sipario} className="rota-tv"><p className="rota-attesa">Attendere, prego...</p></SchermoPs1>
  const { fase, turno, giro, stato } = r
  const com = giro && fase !== 'gira' ? racconta(r, nome) : null
  const male = !!giro && perde(giro)
  const chi = turno && (turno.aperto || giro) ? turno.profilo_id : null
  const avatar = chi && facce?.[chi]?.avatar
  return (
    <SchermoPs1 fondale={sipario} className="rota-tv">
      <Ruota spicchi={r.spicchi} serie={r.serie} giro={giro} grande />
      <div className="rota-lato">
        {com ? <Tabellone key={giro!.id} righe={[esitoCorto(giro!)]} tinta={male ? '#c00820' : '#0a6a2a'} /> : <Tabellone righe={['RUOTA', 'DEL BUCIO', 'DE CULO']} />}
        {fase === 'gira' && <Riquadro><p className="rota-chi">Gira <Cromo come="span" k="s">{nome(giro!.profilo_id)}</Cromo></p></Riquadro>}
        {com && <Riquadro tinta={male ? 'rosso' : 'blu'}>{!['lire', 'punti'].includes(giro!.esito) && <Cromo>{com.titolo}</Cromo>}<p>{com.testo}</p></Riquadro>}
        {r.puoGirare && (
          <Riquadro>{giro ? <><Cromo>Gira ancora</Cromo><p>o se ne va?</p></> : <><p className="rota-chi">Tocca a <Cromo come="span" k="s">{nome(turno!.profilo_id)}</Cromo></p><p>La leva è sul telefono</p></>}</Riquadro>
        )}
        {!turno?.aperto && stato.libera && fase !== 'gira' && <Riquadro><Cromo>Ruota libera</Cromo><p>Chi vuole tira la leva dal telefono</p></Riquadro>}
        {turno?.lasciato && fase !== 'gira' && <Riquadro tinta="viola"><Cromo k="s">{nome(turno.profilo_id)} si ritira</Cromo></Riquadro>}
        {fase === 'vuota' && !turno?.lasciato && !stato.libera && <Riquadro><p>Il destino aspetta la prossima vittima.</p></Riquadro>}
        {chi && avatar && <Figura chi={chi} immagine={avatar} posa={fase === 'gira' ? 'balla' : com ? (male ? 'inchino' : 'esulta') : 'saluto'} busto giro={-0.25} />}
      </div>
    </SchermoPs1>
  )
}
