import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useAnniATempo } from '../comune/anniATempo'
import { Attesa, Cancello } from '../comune/sessione'
import { ProviderSerata, useSerata } from '../comune/serata'
import { useSchermoSveglio } from '../comune/schermoSveglio'
import { mancano, oraItaliana, useAdesso } from '../comune/orologio'
import { useComandoScaletta, useScaletta, type Catena } from '../comune/scaletta'
import { useMusica } from '../comune/musica'
import { Finestra, Icona } from '../comune/win98/Win98'
import { MODULI, trovaModulo } from '../moduli/elenco'
import { useMissioni } from '../moduli/missioni/motore'
import { daConfermare, useTombola } from '../moduli/tombola/motore'
import type { Serata } from '../comune/tipi'
import { PANNELLI_REGIA } from './registro'
import { useComando } from './comando'
import { Aiuto, Errore } from './Pezzi'
import { MODI, Musica, Suoni, useComandoMusica } from './Musica'
import { Scaletta } from './Scaletta'
import { Anno, Annuncio, ICONE_MODULI, InOnda, Mezzanotte } from './Serata'
import { Punti } from './Punti'
import { Gacha } from './Gacha'
import { AnnoInArrivo } from './AnniATempo'
import { DaConsegnare, RicordaCerimonia, useCoda, useRicordaCerimonia } from './Coda'
import { Facce } from './Facce'
import { Salute, useSalute } from './Salute'
import { Prova } from './Prova'
import { Orologio } from './Orologio'
import { Rientro } from './Rientro'
import { StrisciaInstalla } from '../comune/Installa'

export default function App() {
  return (
    <Cancello soloStaff sottotitolo="Regia">
      <ProviderSerata><Regia /></ProviderSerata>
    </Cancello>
  )
}

/** Le schede a sinistra: id, nome sul tasto, icona, titolo della finestra. I giochi usano l'id del modulo. */
const SCHEDE = [
  ['serata', 'Serata', 'computer', 'Serata'],
  ['tutorial', 'Tutorial', 'info', 'Come funziona'],
  ['anni', 'Anni', 'calendario', 'L\'anno in TV'],
  ['squizz', 'Squizz', 'punto', 'Squizz'],
  ['missioni', 'Missioni', 'busta', 'Missioni segrete'],
  ['tombola', 'Tombola', 'tombola', 'Tombola segreta'],
  ['asta', 'Asta', 'martello', 'Asta'],
  ['rota', 'Ruota', 'ruota', 'Ruota del Bucio de culo'],
  ['fotten', 'Fotten', 'pad', 'Torneo di Fotten'],
  ['gacha', 'Gacha', 'pallina', 'Gacha'],
  ['punti', 'Punti', 'coppa', 'Punti'],
  ['musica', 'Musica', 'cassetta', 'Musica'],
  ['annunci', 'Annunci', 'megafono', 'Annunci e mezzanotte'],
  ['facce', 'Facce, test', 'persona', 'Facce e modalità test'],
  ['salute', 'Salute', 'cuore', 'Salute'],
  ['orologio', 'Orologio', 'orologio', 'Orologio di prova'],
] as const
/** Salute sta vicino all'ora, come le icone di Windows: a sinistra i tasti sono già alti quanto basta. L'orologio di prova si apre toccando l'ora, solo in modalità test. */
const A_SINISTRA = SCHEDE.filter(([id]) => id !== 'salute' && id !== 'orologio')
type Scheda = (typeof SCHEDE)[number][0]

// Pensata per il Galaxy Tab S10 FE in orizzontale: schede a sinistra, una finestra per volta, e in basso ciò che serve sempre.
function Regia() {
  const { serata, collegato } = useSerata()
  useSchermoSveglio()
  const { comanda, errore } = useComando()
  const salute = useSalute()
  const missioni = useMissioni()
  const [tombola] = useTombola()
  const coda = useCoda()
  const dopoCerimonia = useRicordaCerimonia()
  const anni = useAnniATempo()?.coda ?? []
  /** L'ultimo anno a cui si è risposto "Dopo": la striscia torna allo scatto seguente, la coda resta nella scheda Anni. */
  const [annoDopo, setAnnoDopo] = useState(0)
  // Al cambio di modalità test la pagina riparte da zero: la scheda aperta resta quella.
  const [aperta, setAperta] = useState<Scheda>(() => SCHEDE.find(([id]) => id === sessionStorage.getItem('regia-scheda'))?.[0] ?? 'serata')
  // Spento il test, l'orologio di prova non c'è più.
  const scheda: Scheda = aperta === 'orologio' && serata && !serata.prova ? 'facce' : aperta
  const setScheda = (id: Scheda) => { sessionStorage.setItem('regia-scheda', id); setAperta(id) }
  /** La scheda coi comandi di un modulo. Conto alla rovescia e classifica non ce l'hanno. */
  const comandiDi = (id: string) => SCHEDE.find(([x]) => x === id && PANNELLI_REGIA[x])?.[0]
  // Se si guardano i comandi del gioco in onda, si resta su ciò che va in onda anche quando cambia (catena, altro tablet).
  const prima = useRef(serata?.modulo)
  useEffect(() => {
    const vecchio = prima.current
    prima.current = serata?.modulo
    if (vecchio && serata && vecchio !== serata.modulo && scheda === vecchio) setScheda(comandiDi(serata.modulo) ?? 'serata')
  })
  const catena = useScaletta(15_000)
  const [aiuto, setAiuto] = useState(() => localStorage.getItem('regia-aiuto') !== 'no')
  if (!serata) return <Attesa />
  const [, , icona, titolo] = SCHEDE.find(([id]) => id === scheda)!
  const Gioco: ComponentType | undefined = PANNELLI_REGIA[scheda]
  const cerimonia = scheda !== 'gacha' && !coda.length && dopoCerimonia
  const avvisi: Partial<Record<Scheda, number>> = {
    anni: anni.length,
    missioni: missioni?.contestazioni.filter((c) => c.stato === 'aperta').length,
    tombola: daConfermare(tombola).length,
    gacha: coda.length,
    salute: salute?.problemi,
  }
  return (
    <Aiuto.Provider value={aiuto}>
      <div className="regia regia-tavolo w98 w98-scrivania">
        <nav className="regia-schede" aria-label="Schede della regia">
          {A_SINISTRA.map(([id, nome, disegno]) => (
            <button key={id} aria-current={id === scheda ? 'page' : undefined} onClick={() => setScheda(id)}>
              <Icona nome={disegno} />{nome}{!!avvisi[id] && <b className="regia-conta" aria-label={`${avvisi[id]} da vedere`}>{avvisi[id]}</b>}
            </button>
          ))}
        </nav>
        <main>
          <Finestra titolo={`Regia - ${titolo}`} icona={icona} className="regia-finestra">
            {!collegato && <Errore testo="Rete assente. Ci riprovo da solo..." />}
            <Errore testo={errore} />
            <div className={`regia-scheda scheda-${scheda}`} key={scheda}>
              {scheda === 'serata' && <><StrisciaInstalla className="largo" /><InOnda serata={serata} comanda={comanda} grandi apri={PANNELLI_REGIA[serata.modulo] && (() => setScheda(serata.modulo as Scheda))} /><Anno serata={serata} comanda={comanda} /><Scaletta serata={serata} catena={catena} /></>}
              {Gioco && <Gioco />}
              {scheda === 'gacha' && <Gacha />}
              {scheda === 'punti' && <Punti />}
              {scheda === 'musica' && <Musica />}
              {scheda === 'annunci' && <><Annuncio serata={serata} comanda={comanda} /><Mezzanotte serata={serata} comanda={comanda} /></>}
              {scheda === 'facce' && <><Facce /><div className="regia-colonna"><Rientro><Prova accesa={serata.prova} orologio={() => setScheda('orologio')} /></Rientro></div></>}
              {scheda === 'salute' && <Salute salute={salute} />}
              {scheda === 'orologio' && <Orologio serata={serata} />}
            </div>
          </Finestra>
          {serata.prova && <p className="in-prova">MODALITÀ TEST</p>}
          <button className="regia-aiuto" aria-pressed={aiuto} aria-label="Spiegazioni" onClick={() => { localStorage.setItem('regia-aiuto', aiuto ? 'no' : 'si'); setAiuto(!aiuto) }}>?</button>
        </main>
        {/* Una striscia per volta, o i comandi non ci stanno più. */}
        {cerimonia ? <RicordaCerimonia apri={() => setScheda('gacha')} dopo={cerimonia} />
          : anni.length > 0 && anni.at(-1)! > annoDopo ? <AnnoInArrivo coda={anni} dopo={() => setAnnoDopo(anni.at(-1)!)} />
            : scheda !== 'gacha' && <DaConsegnare coda={coda} apri={() => setScheda('gacha')} />}
        <Barra serata={serata} catena={catena} orologio={serata.prova ? () => setScheda('orologio') : undefined} manda={(id) => { comanda({ modulo: id }); setScheda(comandiDi(id) ?? scheda) }} salute={<button aria-current={scheda === 'salute' ? 'page' : undefined} aria-pressed={scheda === 'salute'} onClick={() => setScheda('salute')}><Icona nome="cuore" />Salute{!!avvisi.salute && <b className="regia-conta" aria-label={`${avvisi.salute} da vedere`}>{avvisi.salute}</b>}</button>} />
      </div>
    </Aiuto.Provider>
  )
}

/** Sempre a portata di dito: sottofondo, cosa va in onda, suoni della TV, ora e quanto manca. */
function Barra({ serata, catena, manda, salute, orologio }: { serata: Serata; catena: Catena | null; manda: (id: string) => void; salute: ReactNode; /** Solo in modalità test: l'ora diventa un tasto. */ orologio?: () => void }) {
  const [aperto, setAperto] = useState<'onda' | 'modo' | 'suoni' | null>(null)
  const tocca = (quale: typeof aperto) => setAperto(aperto === quale ? null : quale)
  const musica = useMusica()
  const { comanda: comandaMusica, errore } = useComandoMusica()
  const { fai, occupato } = useComandoScaletta(catena)
  const ora = useAdesso(500)
  const m = mancano(serata.mezzanotte, ora)
  const modulo = trovaModulo(serata.modulo)
  useEffect(() => setAperto((a) => (a === 'onda' ? null : a)), [serata.modulo])
  const stato = musica?.stato
  const [, nomeModo, iconaModo] = MODI.find(([m]) => m === stato?.modo) ?? MODI[0]
  const muta = !!stato && (!stato.effetti || !stato.generale)
  return (
    <footer className="w98-barra regia-barra">
      <button className="regia-modo" aria-expanded={aperto === 'modo'} aria-label={`Sottofondo: ${nomeModo}`} onClick={() => tocca('modo')}><Icona nome={iconaModo} />{nomeModo}</button>
      {aperto === 'modo' && (
        <div className="regia-menu del-modo w98-finestra" role="menu" aria-label="Sottofondo">
          {MODI.map(([m, nome, icona]) => <button key={m} role="menuitem" className="w98-piatto" aria-current={m === stato?.modo} onClick={() => { setAperto(null); comandaMusica({ modo: m }) }}><Icona nome={icona} />{nome}</button>)}
        </div>
      )}
      <button className="regia-onda" aria-expanded={aperto === 'onda'} onClick={() => tocca('onda')}><Icona nome={ICONE_MODULI[modulo.id]} />In onda:<b>{modulo.nome}</b></button>
      {aperto === 'onda' && (
        <div className="regia-menu w98-finestra" role="menu" aria-label="Manda in onda">
          {MODULI.map((x) => <button key={x.id} role="menuitem" className="w98-piatto" aria-current={x.id === modulo.id} onClick={() => { setAperto(null); manda(x.id) }}><Icona nome={ICONE_MODULI[x.id]} />{x.nome}</button>)}
        </div>
      )}
      {catena?.viva && catena.prossimo && <button disabled={occupato} onClick={() => fai('avanti')}>Avanti: {catena.prossimo.nome}{catena.tra ? ` (${catena.tra})` : ''}</button>}
      <span className="regia-spazio" />
      {salute}
      <button className="regia-cassa" aria-expanded={aperto === 'suoni'} aria-label={muta ? 'Suoni della TV, qualcosa è spento' : 'Suoni della TV'} onClick={() => tocca('suoni')}><Icona nome={muta ? 'muto' : 'altoparlante'} /></button>
      {aperto === 'suoni' && stato && <div className="regia-menu dei-suoni w98-finestra" role="group" aria-label="Suoni della TV"><Suoni stato={stato} comanda={comandaMusica} /><Errore testo={errore} /></div>}
      {orologio ? <button className="regia-ora" aria-label="Orologio di prova" onClick={orologio}><Icona nome="orologio" /><b>{oraItaliana(ora, true)}</b>{serata.ora_scarto_ms ? 'simulata' : 'vera'}</button>
        : <span className="w98-vassoio"><b>{oraItaliana(ora)}</b>{m.totale_s > 0 && <span>mancano {m.giorni ? `${m.giorni}g ` : ''}{m.ore}:{String(m.minuti).padStart(2, '0')}</span>}</span>}
    </footer>
  )
}
