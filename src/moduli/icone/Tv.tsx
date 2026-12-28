import { useEffect, useRef, useState } from 'react'
import { usePersone } from '../../comune/persone'
import { descrivi, useDisegni, useIcone, type Disegni, type Icona } from './motore'
import { Striscia } from './Striscia'
import './icone.css'

type Posa = 'fermo' | 'colpo' | 'sconfitta'

export default function Tv() {
  const { scontro: c, fase, serie, secondi } = useIcone(0)
  const { persone } = usePersone()
  const disegni = useDisegni(c, false)
  const colpo = useColpi(c?.id, c?.votato.length ?? 0)
  if (!c) return <p className="ciano">Chi sarà l'icona degli anni '90? Tenete pronti i telefoni.</p>
  const chiuso = fase === 'esito'
  const vincitrice = chiuso ? (c.vince === c.a.id ? c.a : c.b) : null
  const lato = (quale: 'a' | 'b') => {
    const x = c[quale]
    const posa: Posa = chiuso ? (vincitrice!.id === x.id ? 'fermo' : 'sconfitta') : colpo === quale ? 'colpo' : 'fermo'
    return (
      <article className={`icona-lato${chiuso ? (posa === 'fermo' ? ' vince' : ' perde') : ''}`} data-posa={posa}>
        <Figura icona={x} disegni={disegni[x.id]} posa={posa} specchia={quale === 'b'} />
        <h3>{x.nome}</h3>
        <p className="ciano">{chiuso ? `${quale === 'a' ? c.voti_a : c.voti_b} ${(quale === 'a' ? c.voti_a : c.voti_b) === 1 ? 'voto' : 'voti'}` : descrivi(c, quale, serie)}</p>
        {!chiuso && <p>{x.frase}</p>}
      </article>
    )
  }
  return (
    <section className="icone-tv">
      <h2 className="giallo">{vincitrice ? `VINCE ${vincitrice.nome}!` : 'CHI PASSA?'}</h2>
      <div className="icone-ring">
        {lato('a')}
        <div className="icone-vs">{chiuso ? '' : fase === 'conti' ? '...' : secondi}<span>VS</span></div>
        {lato('b')}
      </div>
      <p className="icone-sotto">{!chiuso ? `Hanno votato in ${c.votato.length} su ${persone.length}`
        : `${c.pari ? (c.fase === 'campione' ? 'Pareggio: resta la campionessa. ' : 'Pareggio: ha deciso il caso. ') : ''}${
          c.campione !== c.vince ? 'Adesso la aspetta la campionessa in carica.' : (c.di_fila ?? 1) > 1 ? `È la vittoria numero ${c.di_fila} di fila.` : 'È la nuova campionessa.'}`}</p>
    </section>
  )
}

/** A ogni voto che arriva parte un colpo, da un lato a caso: fa scena e non dice per chi si è votato. */
function useColpi(scontro: number | undefined, voti: number) {
  const [colpo, setColpo] = useState<'a' | 'b' | null>(null)
  const prima = useRef({ scontro, voti })
  useEffect(() => {
    const nuovo = prima.current.scontro === scontro && voti > prima.current.voti
    prima.current = { scontro, voti }
    if (!nuovo) return
    setColpo(Math.random() < 0.5 ? 'a' : 'b')
    const t = window.setTimeout(() => setColpo(null), 750)
    return () => clearTimeout(t)
  }, [scontro, voti])
  return colpo
}

function Figura({ icona, disegni, posa, specchia }: { icona: Icona; disegni?: Disegni; posa: Posa; specchia: boolean }) {
  const striscia = disegni?.[posa] ?? disegni?.fermo
  if (striscia) return <Striscia src={striscia} quanti={striscia === disegni?.fermo ? 16 : 8} ciclo={posa === 'fermo'} specchia={specchia} />
  if (disegni?.ritratto) return <img className="icona-striscia" src={disegni.ritratto} alt="" style={specchia ? { transform: 'scaleX(-1)' } : undefined} />
  return <div className="icona-striscia icona-senza" aria-hidden="true">{icona.nome[0]}</div>
}
