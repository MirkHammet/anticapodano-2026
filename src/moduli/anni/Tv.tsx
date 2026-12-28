import { useEffect, useState, type ReactNode } from 'react'
import { adesso } from '../../comune/orologio'
import { Cromo, Riquadro } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import { T, Fondo, entro } from '../../comune/televideo/Teletext'
import { Finestra, Icona } from '../../comune/win98/Win98'
import { PaginaTv } from '../../tv/PaginaTv'
import { Schermo98 } from '../../tv/Schermo98'
import giungla from '../../comune/ps1/scene/giungla.webp'
import { APERTURA_S, stileAnno, useAnni, type Pagina, type StatoAnni } from './motore'
import './anni.css'

type Vista = { anno: number; pagina: Pagina; quante: number; righe: Pagina[]; stato: StatoAnni }

export default function Tv() {
  const { stato, pagina, quante, righe } = useAnni(true)
  if (!stato?.anno || !pagina) return <PaginaTv pagina={301}><T r={12} centro tinta="ciano">Attendere, prego...</T></PaginaTv>
  const vista = { anno: stato.anno, pagina, quante, righe, stato }
  if (pagina.ordine === 0) return <Apertura {...vista} />
  const Pagina = { televideo: PaginaTelevideo, enciclopedia: Enciclopedia, videogioco: Videogioco }[stileAnno(stato.anno)]
  return <Pagina key={pagina.ordine} {...vista} />
}

const CIFRE = import.meta.glob<string>('../../comune/ps1/scene/cifre/*.webp', { eager: true, import: 'default' })
const ANNI = Array.from({ length: 12 }, (_, i) => 1989 + i)

/** Primo livello di un platform: l'anno piomba in scena, le casse dicono cosa si fa. */
function Apertura({ anno, pagina, stato }: Vista) {
  return (
    <SchermoPs1 fondale={giungla} className="anni-apertura">
      <p className="giungla anni-quale">{anno > 1989 ? `ANNO ${anno - 1989} DI 11` : 'ANNO ZERO'}</p>
      {/* Le icone si sfidano dal 1990: nell'anno zero la loro cassa è chiusa. */}
      {anno === 1989 && <p className="giungla anni-chiusa">DAL ’90!</p>}
      <div className="anni-cifre" role="img" aria-label={String(anno)}>
        {[...String(anno)].map((c, i) => <i key={i} style={{ backgroundImage: `url(${CIFRE[`../../comune/ps1/scene/cifre/${c}.webp`]})`, animationDelay: `${0.1 + i * 0.17}s, ${1 + i * 0.13}s` }} />)}
      </div>
      <div className="anni-insegna"><h2 className="giungla">{pagina.titolo}</h2>{pagina.testo && <p>{pagina.testo}</p>}</div>
      <Conta stato={stato} />
      <ol className="anni-lastre">{ANNI.map((a) => <li key={a} className={a === anno ? 'qui' : a < anno ? 'fatto' : ''}>’{String(a).slice(2)}</li>)}</ol>
    </SchermoPs1>
  )
}
/** Secondi che mancano alla prima pagina, sulla cassa rossa. */
function Conta({ stato }: { stato: StatoAnni }) {
  const quanti = () => Math.max(0, Math.ceil((Date.parse(stato.inizia_il) + APERTURA_S * 1000 - adesso()) / 1000))
  const [s, setS] = useState(quanti)
  useEffect(() => {
    const t = window.setInterval(() => setS(quanti()), 100)
    return () => clearInterval(t)
  })
  return <p className="giungla anni-conta" key={s}>{stato.pausa ? '' : s || '!'}</p>
}

/** A capo sulle parole, entro `n` caratteri. */
function righeDi(testo: string, n: number) {
  const righe = ['']
  for (const p of testo.split(/\s+/)) {
    const u = righe.length - 1
    if (righe[u] && righe[u].length + 1 + p.length > n) righe.push(p)
    else righe[u] = righe[u] ? `${righe[u]} ${p}` : p
  }
  return righe
}

function PaginaTelevideo({ anno, pagina, quante }: Vista) {
  return (
    <PaginaTv pagina={301} className="anni-televideo">
      <Fondo r={1} righe={2} tinta="blu" />
      <T r={1} doppia tinta="giallo">{`L'ANNO IN TV: ${anno}`}</T>
      <T r={1} fine={40} doppia className="anni-numero">{`${pagina.ordine}/${quante}`}</T>
      {pagina.data && <T r={3.4} centro tinta="ciano">{pagina.data.toUpperCase()}</T>}
      {pagina.immagine && <img src={pagina.immagine} alt="" />}
      <T r={18.9} doppia tinta="giallo" come="h2">{entro(pagina.titolo.toUpperCase(), 40)}</T>
      {righeDi(pagina.testo, 40).slice(0, 3).map((l, i) => <T key={i} r={21 + i * 1.1}>{l}</T>)}
      <T r={24} tinta="magenta">{`Dopo i ricordi: Squizz ${anno}`}</T>
      <T r={24} fine={40} tinta="giallo">{pagina.ordine < quante ? 'segue' : 'fine'}</T>
    </PaginaTv>
  )
}

const VOCI: Record<string, [nome: string, icona: string]> = {
  televisione: ['Televisione', 'tv'], cinema: ['Cinema', 'faccina_oh'], videogiochi: ['Videogiochi', 'pad'], computer: ['Computer', 'computer'], musica: ['Musica', 'nota'],
  edicola: ['Edicola', 'busta'], merenda: ['Merenda', 'cuore'], scuola: ['Scuola', 'calendario'], sport: ['Sport', 'coppa'], sigle: ['Sigle', 'nota'],
}
const voce = (tipo: string): [string, string] => VOCI[tipo.toLowerCase()] ?? [tipo[0].toUpperCase() + tipo.slice(1), 'info']
const TASTI = ['M1 1h2v8H1zM8 1v8H7V8H6V7H5V6H4V4h1V3h1V2h1V1z', 'M2 1h1v1h1v1h1v1h1v2H5v1H4v1H3v1H2z', 'M2 1h2v8H2zM6 1h2v8H6z', 'M7 1h2v8H7zM2 1h1v1h1v1h1v1h1v2H5v1H4v1H3v1H2z']

/** Enciclopedia su CD-ROM. */
function Enciclopedia({ anno, pagina, quante, righe }: Vista) {
  const tipi = [...new Set([...righe.filter((r) => r.ordine > 0).map((r) => r.tipo.toLowerCase()), 'televisione', 'cinema', 'videogiochi', 'musica', 'scuola', 'sport'])].slice(0, 8)
  return (
    <Schermo98 attivita={{ icona: 'computer', nome: `Enciclopedia ${anno}` }}>
      <Finestra titolo={`Enciclopedia Multimediale ${anno} (disco ${anno - 1989} di 11)`} icona="computer" menu={['File', 'Segnalibro', '?']} className="anni-enciclopedia"
        stato={[<span className="anni-numero">Ricordo {pagina.ordine}/{quante}</span>, `Poi: Squizz ${anno}`]}>
        <ul className="anni-voci">{tipi.map((t) => <li key={t} className={t === pagina.tipo.toLowerCase() ? 'scelta' : ''}><Icona nome={voce(t)[1]} />{voce(t)[0]}</li>)}</ul>
        <div className="anni-video">
          <div>{pagina.immagine && <img src={pagina.immagine} alt="" />}</div>
          <p aria-hidden>{TASTI.map((d) => <i key={d}><svg viewBox="0 0 10 10" shapeRendering="crispEdges"><path d={d} /></svg></i>)}<span><b style={{ left: `${(pagina.ordine / quante) * 88}%` }} /></span></p>
        </div>
        <div className="anni-scheda"><p>{pagina.data}</p><h2>{pagina.titolo}</h2><p>{pagina.testo}</p></div>
      </Finestra>
    </Schermo98>
  )
}

/** Scena da videogioco a tutta TV, col riquadro di dialogo. */
function Videogioco({ pagina, quante }: Vista) {
  return (
    <SchermoPs1 className="anni-videogioco" fondale={pagina.immagine ?? undefined}>
      <Riquadro>
        <div><Cromo come="h2">{pagina.titolo}</Cromo><p>{pagina.data}</p></div>
        <p>{pagina.testo}</p>
      </Riquadro>
      <Numero>{pagina.ordine}/{quante}</Numero>
    </SchermoPs1>
  )
}
const Numero = ({ children }: { children: ReactNode }) => <Cromo k="s" className="anni-numero">{children}</Cromo>
