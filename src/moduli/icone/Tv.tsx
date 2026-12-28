import { useEffect, useRef, useState } from 'react'
import { usePersone } from '../../comune/persone'
import { Cromo, Tacche } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import arena from '../../comune/ps1/scene/arena.webp'
import fuoco from '../../comune/ps1/scene/vince.webp'
import { descrivi, useDisegni, useIcone, type Disegni, type Icona, type Scontro } from './motore'
import { Striscia } from './Striscia'
import './icone.css'

type Posa = 'fermo' | 'colpo' | 'sconfitta'

export default function Tv() {
  const { scontro: c, fase, serie, secondi } = useIcone(0)
  const { persone } = usePersone()
  const disegni = useDisegni(c, false)
  const { colpo, quanti } = useColpi(c?.id, c?.votato.length ?? 0)
  if (!c) {
    return (
      <SchermoPs1 fondale={arena} className="icone-tv">
        <div className="icone-attesa"><Cromo come="h2">Scontro tra icone</Cromo><p>Tenete pronti i telefoni</p></div>
      </SchermoPs1>
    )
  }
  if (fase === 'esito') return <Esito c={c} disegni={disegni} />
  const lato = (quale: 'a' | 'b') => {
    const x = c[quale]
    const preso = colpo !== null && colpo !== quale
    return (
      <article key={x.id} className={`icona-lato ${quale}`}>
        <header>
          <Tacche piene={10} tinta={quale === 'a' ? '#40a8ff' : '#ff8820'} />
          <Cromo k={quale === 'a' ? 'i' : 'g'} come="h2" className={x.nome.length > 16 ? 'lungo' : ''}>{x.nome}</Cromo>
          <p>{descrivi(c, quale, serie)}</p>
        </header>
        <div className={`icona-figura ${preso ? 'preso' : ''}`}><Figura icona={x} disegni={disegni[x.id]} posa={colpo === quale ? 'colpo' : 'fermo'} specchia={quale === 'b'} /></div>
        {preso && <Fulmine key={quanti} />}
        <p className="icona-frase">{x.frase}</p>
      </article>
    )
  }
  return (
    <SchermoPs1 fondale={arena} className="icone-tv">
      {lato('a')}{lato('b')}
      <Cromo k={fase === 'vota' && secondi <= 5 ? 'r' : 's'} className="icone-secondi">{fase === 'conti' ? '...' : secondi}</Cromo>
      {colpo && <p key={quanti} className="icone-piu">+1 VOTO</p>}
      <div className="icone-fascia"><Cromo k={quanti ? 'g' : 's'}>{fase === 'conti' ? 'Si contano i voti...' : `Vota dal telefono: ${quanti} su ${persone.length}`}</Cromo></div>
    </SchermoPs1>
  )
}

function Esito({ c, disegni }: { c: Scontro; disegni: Record<number, Disegni> }) {
  const [v, p] = c.vince === c.a.id ? [c.a, c.b] : [c.b, c.a]
  const voti = [c.voti_a ?? 0, c.voti_b ?? 0].sort((x, y) => y - x)
  return (
    <SchermoPs1 fondale={fuoco} className="icone-tv">
      <Cromo k="s" className="icone-punteggio">Vince {voti[0]} a {voti[1]}</Cromo>
      <div className="icona-figura vince"><Figura icona={v} disegni={disegni[v.id]} posa="fermo" /></div>
      <div className="icona-figura perde"><Figura icona={p} disegni={disegni[p.id]} posa="sconfitta" /></div>
      <Cromo k="r" className="icone-ko">K.O.</Cromo>
      <Cromo come="h2" className={`icone-vincitrice ${v.nome.length > 24 ? 'lunghissimo' : v.nome.length > 14 ? 'lungo' : ''}`}>{v.nome}</Cromo>
      <div className="icone-fascia"><Cromo k="s">{`${c.pari ? (c.fase === 'campione' ? 'Pareggio: resta la campionessa. ' : 'Pareggio: ha deciso il caso. ') : ''}${
        c.campione !== c.vince ? 'Ora la aspetta la campionessa' : (c.di_fila ?? 1) > 1 ? `Vittoria di fila numero ${c.di_fila}: resta in gioco` : 'È la nuova campionessa'}`}</Cromo></div>
    </SchermoPs1>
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
  return { colpo, quanti: voti }
}

/** Fulmine spezzato che piomba dal cielo, diverso ogni volta. */
function Fulmine() {
  const [punti] = useState(() => Array.from({ length: 8 }, (_, i) => `${i === 7 ? 150 : 90 + Math.random() * 120},${i * 47}`).join(' '))
  return <svg className="icone-fulmine" viewBox="0 0 300 340" aria-hidden><polyline points={punti} stroke="#4060ff" strokeWidth="26" opacity="0.6" /><polyline points={punti} stroke="#a0d8ff" strokeWidth="14" /><polyline points={punti} stroke="#fff" strokeWidth="6" /></svg>
}

function Figura({ icona, disegni, posa, specchia }: { icona: Icona; disegni?: Disegni; posa: Posa; specchia?: boolean }) {
  const striscia = disegni?.[posa] ?? disegni?.fermo
  if (striscia) return <Striscia src={striscia} quanti={striscia === disegni?.fermo ? 16 : 8} ciclo={posa === 'fermo'} specchia={specchia} />
  if (disegni?.ritratto) return <img className="icona-striscia" src={disegni.ritratto} alt="" style={specchia ? { transform: 'scaleX(-1)' } : undefined} />
  return <div className="icona-striscia icona-senza" aria-hidden="true"><Cromo>{icona.nome[0]}</Cromo></div>
}
