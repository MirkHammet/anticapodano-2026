import { useEffect, useState, type ComponentType } from 'react'
import { Attesa, Cancello } from '../comune/sessione'
import { ProviderSerata, useSerata } from '../comune/serata'
import { mancano, oraItaliana, useAdesso } from '../comune/orologio'
import { useMusica } from '../comune/musica'
import { Finestra, Icona } from '../comune/win98/Win98'
import { MODULI, trovaModulo } from '../moduli/elenco'
import { useMissioni } from '../moduli/missioni/motore'
import type { Serata } from '../comune/tipi'
import { PANNELLI_REGIA } from './registro'
import { useComando, type Comando } from './comando'
import { Aiuto, Errore } from './Pezzi'
import { Musica, useComandoMusica } from './Musica'
import { Anno, Annuncio, ICONE_MODULI, InOnda, Mezzanotte } from './Serata'
import { Punti } from './Punti'
import { Gacha } from './Gacha'
import { DaConsegnare, useCoda } from './Coda'
import { Facce } from './Facce'
import { Salute, useSalute } from './Salute'
import { Prova } from './Prova'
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
  ['anni', 'Anni', 'calendario', 'L\'anno in TV'],
  ['squizz', 'Squizz', 'punto', 'Squizz'],
  ['icone', 'Icone', 'spada', 'Scontro tra icone'],
  ['missioni', 'Missioni', 'busta', 'Missioni segrete'],
  ['asta', 'Asta', 'martello', 'Asta'],
  ['rota', 'Ruota', 'ruota', 'Ruota del Bucio de culo'],
  ['gacha', 'Gacha', 'pallina', 'Gacha'],
  ['punti', 'Punti', 'coppa', 'Punti'],
  ['musica', 'Musica', 'cassetta', 'Musica'],
  ['annunci', 'Annunci', 'megafono', 'Annunci e mezzanotte'],
  ['facce', 'Facce, test', 'persona', 'Facce e modalità test'],
  ['salute', 'Salute', 'cuore', 'Salute'],
] as const
type Scheda = (typeof SCHEDE)[number][0]

// Pensata per il Galaxy Tab S10 FE in orizzontale: schede a sinistra, una finestra per volta, e in basso ciò che serve sempre.
function Regia() {
  const { serata, collegato } = useSerata()
  const { comanda, errore } = useComando()
  const salute = useSalute()
  const missioni = useMissioni()
  const coda = useCoda()
  // Al cambio di modalità test la pagina riparte da zero: la scheda aperta resta quella.
  const [scheda, setAperta] = useState<Scheda>(() => SCHEDE.find(([id]) => id === sessionStorage.getItem('regia-scheda'))?.[0] ?? 'serata')
  const setScheda = (id: Scheda) => { sessionStorage.setItem('regia-scheda', id); setAperta(id) }
  const [aiuto, setAiuto] = useState(() => localStorage.getItem('regia-aiuto') !== 'no')
  if (!serata) return <Attesa />
  const [, , icona, titolo] = SCHEDE.find(([id]) => id === scheda)!
  const Gioco: ComponentType | undefined = PANNELLI_REGIA[scheda]
  const avvisi: Partial<Record<Scheda, number>> = {
    missioni: missioni?.contestazioni.filter((c) => c.stato === 'aperta').length,
    gacha: coda.length,
    salute: salute?.problemi,
  }
  return (
    <Aiuto.Provider value={aiuto}>
      <div className="regia regia-tavolo w98 w98-scrivania">
        <nav className="regia-schede" aria-label="Schede della regia">
          {SCHEDE.map(([id, nome, disegno]) => (
            <button key={id} aria-current={id === scheda ? 'page' : undefined} onClick={() => setScheda(id)}>
              <Icona nome={disegno} />{nome}{!!avvisi[id] && <b className="regia-conta" aria-label={`${avvisi[id]} da vedere`}>{avvisi[id]}</b>}
            </button>
          ))}
        </nav>
        <main>
          <Finestra titolo={`Regia - ${titolo}`} icona={icona} className="regia-finestra">
            {!collegato && <Errore testo="Rete assente. Ci riprovo da solo..." />}
            <Errore testo={errore} />
            {serata.prova && <p className="in-prova"><b>MODALITÀ TEST</b><span>niente di quello che fai adesso conta</span></p>}
            <div className={`regia-scheda scheda-${scheda}`} key={scheda}>
              {scheda === 'serata' && <><StrisciaInstalla className="largo" /><InOnda serata={serata} comanda={comanda} grandi apri={PANNELLI_REGIA[serata.modulo] && (() => setScheda(serata.modulo as Scheda))} /><Anno serata={serata} comanda={comanda} /></>}
              {Gioco && <Gioco />}
              {scheda === 'gacha' && <Gacha />}
              {scheda === 'punti' && <Punti />}
              {scheda === 'musica' && <Musica />}
              {scheda === 'annunci' && <><Annuncio serata={serata} comanda={comanda} /><Mezzanotte serata={serata} comanda={comanda} /></>}
              {scheda === 'facce' && <><Facce /><Prova accesa={serata.prova} /></>}
              {scheda === 'salute' && <Salute salute={salute} />}
            </div>
          </Finestra>
          <button className="regia-aiuto" aria-pressed={aiuto} aria-label="Spiegazioni" onClick={() => { localStorage.setItem('regia-aiuto', aiuto ? 'no' : 'si'); setAiuto(!aiuto) }}>?</button>
        </main>
        {scheda !== 'gacha' && <DaConsegnare coda={coda} apri={() => setScheda('gacha')} />}
        <Barra serata={serata} comanda={comanda} />
      </div>
    </Aiuto.Provider>
  )
}

/** Sempre a portata di dito: musica, cosa va in onda, ora e quanto manca. */
function Barra({ serata, comanda }: { serata: Serata; comanda: Comando }) {
  const [aperto, setAperto] = useState(false)
  const musica = useMusica()
  const { comanda: comandaMusica } = useComandoMusica()
  const ora = useAdesso(500)
  const m = mancano(serata.mezzanotte, ora)
  const modulo = trovaModulo(serata.modulo)
  useEffect(() => setAperto(false), [serata.modulo])
  const modo = musica?.stato.modo
  return (
    <footer className="w98-barra regia-barra">
      <button aria-pressed={modo === 'auto'} aria-label="Musica accesa" onClick={() => comandaMusica({ modo: 'auto' })}><Icona nome="nota" />Musica</button>
      <button aria-pressed={modo === 'ferma'} aria-label="Musica spenta" onClick={() => comandaMusica({ modo: 'ferma' })}>Silenzio</button>
      <button className="regia-onda" aria-expanded={aperto} onClick={() => setAperto(!aperto)}><Icona nome={ICONE_MODULI[modulo.id]} />In onda:<b>{modulo.nome}</b></button>
      {aperto && (
        <div className="regia-menu w98-finestra" role="menu" aria-label="Manda in onda">
          {MODULI.map((x) => <button key={x.id} role="menuitem" className="w98-piatto" aria-current={x.id === modulo.id} onClick={() => { setAperto(false); comanda({ modulo: x.id }) }}><Icona nome={ICONE_MODULI[x.id]} />{x.nome}</button>)}
        </div>
      )}
      <span className="w98-vassoio"><b>{oraItaliana(ora)}</b>{m.totale_s > 0 && <span>mancano {m.giorni ? `${m.giorni}g ` : ''}{m.ore}:{String(m.minuti).padStart(2, '0')}</span>}</span>
    </footer>
  )
}
