import { usePersone } from '../../comune/persone'
import { racconta, useRota } from './motore'
import { Ruota } from './Ruota'
import './rota.css'

export default function Tv() {
  const r = useRota()
  const { nome } = usePersone()
  if (!r) return <p className="ciano">Attendere, prego...</p>
  const { fase, turno, giro, stato } = r
  const libera = giro ? turno!.libera : stato.libera
  const com = giro && fase !== 'gira' ? racconta(r, nome) : null
  return (
    <section className="rota-tv">
      <Ruota spicchi={r.spicchi} serie={r.serie} libera={libera} giro={giro} />
      <div className="rota-dice">
        <h2>RUOTA DEL BUCIO DE CULO</h2>
        {fase === 'gira' && <p className="giallo rota-nome">Gira {nome(giro!.profilo_id)}</p>}
        {com && <><p className="giallo rota-nome">{com.titolo}</p><p>{com.testo}</p></>}
        {r.puoGirare && (
          <p className={giro ? 'ciano' : 'giallo rota-nome'}>
            {giro ? `${nome(turno!.profilo_id)}: gira ancora o te ne vai?` : `Tocca a ${nome(turno!.profilo_id)}`}
          </p>
        )}
        {turno?.aperto && !turno.libera && fase !== 'gira' && <p>Giro {(giro?.numero ?? 0) + 1}. La leva è sul telefono.</p>}
        {!turno?.aperto && stato.libera && fase !== 'gira' && <p className="ciano">Ruota libera: chi vuole tira la leva dal telefono</p>}
        {turno?.lasciato && fase !== 'gira' && <p className="ciano">{nome(turno.profilo_id)} si ritira</p>}
        {fase === 'vuota' && !turno?.lasciato && !stato.libera && <p>Il destino aspetta la prossima vittima.</p>}
      </div>
    </section>
  )
}
