import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useFacce } from '../../comune/facce'
import { Figura } from '../../comune/figura/Figura'
import { adesso, useAdesso } from '../../comune/orologio'
import { Cromo } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import { entro } from '../../comune/televideo/Teletext'
import { numeri, type Incontro, type Numeri, type Torneo } from './motore'

/** Tra un incontro e l'altro si alternano tabellone e VS: ogni giro comincia col tabellone, il resto è VS. */
const GIRO_MS = 45_000
const TABELLONE_MS = 15_000

/** L'incontro da mostrare nella VS, o null se tocca al tabellone. Il giro parte quando il componente compare. */
export function useVersus({ attuale }: Torneo): Incontro | null {
  const ora = useAdesso(500)
  const [dal] = useState(adesso)
  if (attuale?.stato !== 'da_fare') return null
  // Con due risposte si parte subito: se si è ancora qui la regia ha interrotto l'incontro, e il tabellone deve poter tornare.
  const mancaUno = !attuale.pronto_a !== !attuale.pronto_b
  return mancaUno || (ora - dal) % GIRO_MS >= TABELLONE_MS ? attuale : null
}

/** Chi si scontra adesso, come prima di un incontro in un picchiaduro. Quando si combatte non è montata, così non pesa sul gioco. */
export function Versus({ t, incontro: i }: { t: Torneo; incontro: Incontro }) {
  const { nome, daFare } = t
  const [a, b] = [numeri(t, i.a, i.b), numeri(t, i.b, i.a)]
  const dopo = daFare.find((x) => x.id !== i.id)
  const pronti = i.pronto_a && i.pronto_b
  const manca = pronti ? null : i.pronto_a ? i.b : i.pronto_b ? i.a : null
  return (
    <SchermoPs1 className="ft-vs">
      <div className="ft-vs-meta a"><i /></div>
      <div className="ft-vs-meta b"><i /></div>
      <Fiamme />
      <svg className="ft-vs-lama" viewBox="0 0 1280 720" aria-hidden><path d="M712 0 568 720" /><path d="M712 0 568 720" /><path d="M712 0 568 720" /></svg>
      <Sfidante key={i.a} lato="a" chi={i.a} nome={nome(i.a)} n={a} />
      <Sfidante key={i.b} lato="b" chi={i.b} nome={nome(i.b)} n={b} />
      <h2 className="ft-vs-sigla" aria-label="contro"><Cromo come="span">V</Cromo><Cromo come="span">S</Cromo></h2>
      <header><Cromo>Torneo di Fotten</Cromo><p>{`Incontro ${t.numero(i)} di ${t.quanti}`}</p></header>
      <div className="ft-vs-numeri">
        <Riga titolo="Vinti e persi" a={a.vinti} b={b.vinti} testi={[`${a.vinti} - ${a.persi}`, `${b.vinti} - ${b.persi}`]} />
        <Riga titolo="Round vinti" a={a.round} b={b.round} />
        <Riga titolo="Scontri diretti" a={a.diretti} b={b.diretti} />
      </div>
      <footer>
        <p className={manca ? '' : 'ft-vs-lampo'}>{pronti ? 'Pronti, si parte' : manca ? `Manca solo ${entro(nome(manca), 14)}` : 'Ai controller!'}</p>
        <p>{dopo ? `Dopo: ${entro(nome(dopo.a), 15)} contro ${entro(nome(dopo.b), 15)}` : 'È l\'ultimo incontro'}</p>
      </footer>
    </SchermoPs1>
  )
}

const ESITI = { V: 'vinto', P: 'perso', N: 'pareggio' }

/** L'avatar, o la foto finché l'avatar non c'è, o l'iniziale. */
function Sfidante({ lato, chi, nome, n }: { lato: 'a' | 'b'; chi: string; nome: string; n: Numeri }) {
  const faccia = useFacce(chi)?.[chi]
  const foto = faccia?.avatar ?? faccia?.faccia
  const corto = entro(nome, 20)
  const k = lato === 'a' ? 'i' : 'r'
  return (
    <article className={`ft-vs-sfidante ${lato}`}>
      <div className="ft-vs-ritratto">{faccia?.avatar ? <Figura chi={chi} immagine={faccia.avatar} posa="guardia" busto giro={lato === 'a' ? 0.55 : -0.55} /> : foto ? <img src={foto} alt="" /> : <Cromo k={k}>{[...nome][0]?.toUpperCase()}</Cromo>}</div>
      {/* Il nome riempie la sua metà: più è lungo, più è piccolo. */}
      <Cromo k={k} come="h2"><span style={{ fontSize: Math.min(84, 800 / corto.length) }}>{corto}</span></Cromo>
      <p>{n.ultimi.length ? `${n.posto}º posto, ultimi 5:` : 'Al primo incontro'}</p>
      <ol>{n.ultimi.map((e, i) => <li key={i} className={e} aria-label={ESITI[e]}>{e}</li>)}</ol>
    </article>
  )
}

/** Un numero a testa; le due barre dicono a colpo d'occhio chi ne ha di più. */
function Riga({ titolo, a, b, testi = [String(a), String(b)] }: { titolo: string; a: number; b: number; testi?: [string, string] }) {
  const parte = (n: number) => ({ '--parte': n / Math.max(1, a + b) }) as CSSProperties
  return <div><b>{testi[0]}</b><i style={parte(a)} /><span>{titolo}</span><i style={parte(b)} /><b>{testi[1]}</b></div>
}

const LARGO = 160
const ALTO = 36
/** Dal buio al bianco, un colore per ogni grado di calore. */
const CALORE = Array.from({ length: 37 }, (_, c) => [Math.min(255, c * 14), Math.min(255, Math.max(0, c - 9) * 10), Math.max(0, c - 29) * 28])

/** Il fuoco dei videogiochi dell'epoca: ogni punto prende il calore di quello sotto, un po' spostato e un po' più freddo. */
function Fiamme() {
  const tela = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = tela.current!.getContext('2d')!
    const immagine = c.createImageData(LARGO, ALTO)
    const calore = new Uint8Array(LARGO * ALTO).fill(CALORE.length - 1, LARGO * (ALTO - 1))
    const brucia = () => {
      for (let p = 0; p < LARGO * (ALTO - 1); p++) {
        const caso = Math.floor(Math.random() * 3)
        calore[p] = Math.max(0, calore[Math.min(calore.length - 1, p + LARGO + caso - 1)] - caso)
      }
    }
    const disegna = () => {
      calore.forEach((v, p) => immagine.data.set([...CALORE[v], v * 7], p * 4))
      c.putImageData(immagine, 0, 0)
    }
    // Il fuoco è già acceso quando la schermata compare.
    for (let i = 0; i < ALTO * 2; i++) brucia()
    disegna()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setInterval(() => { brucia(); disegna() }, 70)
    return () => clearInterval(t)
  }, [])
  return <canvas ref={tela} className="ft-vs-fiamme" width={LARGO} height={ALTO} aria-hidden />
}
