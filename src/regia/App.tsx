import { useState, type ComponentType } from 'react'
import { Attesa, Cancello } from '../comune/sessione'
import { ProviderSerata, useSerata } from '../comune/serata'
import { Testata } from '../comune/Testata'
import { PANNELLI_REGIA } from './registro'
import { MODULI } from '../moduli/elenco'
import { useComando } from './comando'
import { Musica } from './Musica'
import { Annuncio, Anno, InOnda, Mezzanotte } from './Serata'
import { Punti } from './Punti'
import { Gadget } from './Gadget'
import { Facce } from './Facce'
import { Salute, useSalute } from './Salute'
import { Prova } from './Prova'

export default function App() {
  return (
    <Cancello soloStaff sottotitolo="Regia">
      <ProviderSerata><Regia /></ProviderSerata>
    </Cancello>
  )
}

// Pensata per il Galaxy Tab S10 FE in orizzontale: schede a sinistra, comandi al centro, musica e modulo in onda sempre a destra.
function Regia() {
  const { serata, collegato } = useSerata()
  const { comanda, errore } = useComando()
  const salute = useSalute()
  const [scheda, setScheda] = useState('serata')
  if (!serata) return <Attesa />
  const giochi = MODULI.filter((m) => PANNELLI_REGIA[m.id])
  const schede = [['serata', 'Serata'], ...giochi.map((m) => [m.id, m.nome]), ['punti', 'Punti e premi'], ['salute', 'Salute']]
  const Gioco: ComponentType | undefined = PANNELLI_REGIA[scheda]
  return (
    <div className="regia">
      <Testata pagina={900} />
      {!collegato && <p className="avviso">Rete assente. Ci riprovo da solo...</p>}
      {errore && <p className="errore" role="alert">{errore}</p>}
      <div className="regia-corpo">
        <nav className="regia-schede" aria-label="Schede della regia">
          {schede.map(([id, nome]) => (
            <button key={id} className={id === scheda ? 'tasto-giallo' : ''} aria-current={id === scheda ? 'page' : undefined} onClick={() => setScheda(id)}>
              {nome}{id === 'salute' && salute && salute.problemi > 0 && <span className="regia-guai" aria-label={`${salute.problemi} problemi`}> ({salute.problemi})</span>}
            </button>
          ))}
        </nav>
        <main>
          {scheda === 'serata' && <><Anno serata={serata} comanda={comanda} /><Annuncio serata={serata} comanda={comanda} /><Mezzanotte serata={serata} comanda={comanda} /><Prova accesa={serata.prova} /></>}
          {Gioco && <section className="riquadro" key={scheda}><Gioco /></section>}
          {scheda === 'punti' && <><Punti /><Gadget /></>}
          {scheda === 'salute' && <><Salute salute={salute} /><Facce /></>}
        </main>
        <aside>
          <InOnda serata={serata} comanda={comanda} />
          <Musica />
        </aside>
      </div>
    </div>
  )
}
