import { Cromo } from '../../comune/ps1/Ps1'
import { descrivi, useDisegni, useIcone, useVoto } from './motore'
import './icone.css'

export default function Ospite() {
  const { scontro: c, fase, serie, secondi } = useIcone(4_000)
  const disegni = useDisegni(c, true)
  const { voto, vota, errore } = useVoto(c)
  if (!c) return <section className="ps1 ps1-telefono icone-telefono"><div className="icone-fermo"><Cromo come="h2">Scontro tra icone</Cromo><p>Tra poco si vota: chi è l'icona degli anni '90?</p></div></section>
  const scelta = voto && c[voto.scelta === 1 ? 'a' : 'b']
  if (fase === 'esito') {
    const v = c.vince === c.a.id ? c.a : c.b
    const ritratto = disegni[v.id]?.ritratto
    return (
      <section className="ps1 ps1-telefono icone-telefono">
        <div className="icone-fermo">
          <Cromo k="s">VINCE {Math.max(c.voti_a ?? 0, c.voti_b ?? 0)} A {Math.min(c.voti_a ?? 0, c.voti_b ?? 0)}</Cromo>
          {ritratto && <img src={ritratto} alt="" />}
          <Cromo come="h2">{v.nome}</Cromo>
          {scelta && <p>{scelta.id === v.id ? 'Hai votato per chi vince.' : `Avevi votato ${scelta.nome}. Che gusti.`}</p>}
          <p className="icone-piano">Guarda la TV!</p>
        </div>
      </section>
    )
  }
  return (
    <section className="ps1 ps1-telefono icone-telefono">
      <header><Cromo k="s" come="h2">{fase === 'pari' ? 'Pareggio!' : fase === 'conti' ? 'Si conta...' : voto?.stato === 'ok' ? 'Hai votato' : 'Chi passa?'}</Cromo>{fase === 'vota' && <Cromo k="r">{secondi}</Cromo>}</header>
      {([1, 2] as const).map((n) => {
        const quale = n === 1 ? 'a' : 'b'
        const x = c[quale]
        const mio = voto?.scelta === n
        return (
          <button key={n} aria-pressed={mio} disabled={fase !== 'vota'} onClick={() => vota(n)}>
            {disegni[x.id]?.ritratto && <img src={disegni[x.id].ritratto!} alt="" />}
            <Cromo k={quale === 'a' ? 'i' : 'g'} come="b">{x.nome}</Cromo>
            <span><small>{descrivi(c, quale, serie)}</small><b>{mio ? (voto.stato === 'ok' ? 'Votato!' : 'Invio...') : voto ? 'Cambia' : 'Vota'}</b></span>
          </button>
        )
      })}
      <Cromo className="icone-vs">VS</Cromo>
      <p className={errore ? 'errore' : 'icone-piano'} role={errore ? 'alert' : undefined}>{errore ?? (fase === 'pari' ? `${c.voti_a} a ${c.voti_b}: tra poco si rivota` : voto ? 'Puoi cambiare idea finché c’è tempo' : 'Un tocco e parte un fulmine in TV')}</p>
    </section>
  )
}
