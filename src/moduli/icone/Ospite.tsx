import { descrivi, useDisegni, useIcone, useVoto } from './motore'
import './icone.css'

export default function Ospite() {
  const { scontro: c, fase, serie, secondi } = useIcone(4_000)
  const disegni = useDisegni(c, true)
  const { voto, vota, errore } = useVoto(c)
  if (!c) return <p>Tra poco si vota: chi è l'icona degli anni '90?</p>
  const scelta = voto && c[voto.scelta === 1 ? 'a' : 'b']
  if (fase === 'esito') {
    const v = c.vince === c.a.id ? c.a : c.b
    return (
      <div className="icone-telefono">
        <h2 className="fascia"><span>VINCE</span><span>{c.voti_a} a {c.voti_b}</span></h2>
        <p className="giallo icone-esito">{v.nome}</p>
        {scelta && <p>{scelta.id === v.id ? 'Hai votato per chi vince.' : `Avevi votato ${scelta.nome}. Che gusti.`}</p>}
        <p className="ciano">Guarda la TV!</p>
      </div>
    )
  }
  return (
    <div className="icone-telefono">
      <h2 className="fascia"><span>CHI PASSA?</span><span>{fase === 'vota' ? secondi : 'si conta'}</span></h2>
      {([1, 2] as const).map((n) => {
        const quale = n === 1 ? 'a' : 'b'
        const x = c[quale]
        const mio = voto?.scelta === n
        return (
          <button key={n} className={mio ? 'tasto-giallo' : ''} aria-pressed={mio} disabled={fase !== 'vota'} onClick={() => vota(n)}>
            {disegni[x.id]?.ritratto && <img src={disegni[x.id].ritratto!} alt="" />}
            <span><b>{x.nome}</b><small>{descrivi(c, quale, serie)}</small><small>{mio ? (voto.stato === 'ok' ? 'Votato!' : 'Invio in corso...') : voto ? 'Cambia idea: vota questa' : 'Vota'}</small></span>
          </button>
        )
      })}
      {errore && <p className="errore" role="alert">{errore}</p>}
    </div>
  )
}
