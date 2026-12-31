import { useEffect, useState, type KeyboardEvent } from 'react'
import { Avviso, Finestra, Icona, Led, due } from '../../comune/win98/Win98'
import { ilPremio, nomePremio, tiManca, useComandoTombola, useCoperti, useElenco, useMiaTombola, vale, type MiaTombola } from './motore'
import '../squizz/squizz.css'
import './tombola.css'

const Segno = () => <svg viewBox="0 0 7 7" shapeRendering="crispEdges" role="img" aria-label="successo"><path fill="currentColor" d="M0 2h1v1h1v1h1V3h1V2h1V1h1V0h1v3H6v1H5v1H4v1H3v1H2V6H1V5H0z" /></svg>

/** La propria cartella: si segna da sola. Toccando una casella si segnala cosa è successo. */
export default function Ospite() {
  const g = useMiaTombola()
  const [elenco, setElenco] = useState(false)
  if (!g) return <Finestra titolo="Tombola segreta" icona="tombola" avviso className="to-telefono"><p>Attendere, prego...</p></Finestra>
  if (!g.cartella) return <Attesa finita={!!g.partita?.chiusa_il} />
  return elenco && !g.partita?.chiusa_il ? <Elenco g={g} chiudi={() => setElenco(false)} /> : <Cartella g={g} apri={() => setElenco(true)} />
}

function Attesa({ finita }: { finita: boolean }) {
  return (
    <Finestra titolo="Tombola segreta" icona="tombola" avviso className="to-telefono" stato={['Arriva da sola: non devi fare niente']}>
      <div className="to-attesa">
        <Avviso icona="tombola" lato={96} titolo={finita ? 'La tombola è già finita' : 'La tua cartella non è ancora arrivata'}>{finita ? 'Guarda la TV per sapere chi ha vinto.' : 'La consegna la regia, a tutti insieme.'}</Avviso>
        <ol className="w98-incavo">
          <li>15 cose che possono succedere stasera.</li>
          <li>Ne succede una? Segnalala: se la regia conferma, si segna da sola.</li>
          <li>Quelle col "?" si scoprono solo allora.</li>
        </ol>
      </div>
    </Finestra>
  )
}

function Cartella({ g, apri }: { g: MiaTombola; apri: () => void }) {
  // Resta gialla finché non si esce dalla pagina.
  const [primaDi] = useState(g.vista)
  const eventi = useElenco()
  const { fai, errore, invio } = useComandoTombola('tombola_azione')
  const [chiede, setChiede] = useState<string | null>(null)
  const scoperte = g.nuove.filter((c) => c.coperta)
  const premio = scoperte.length ? undefined : g.vinti[0]
  const { guardate } = g
  const daGuardare = !scoperte.length && g.nuove.length > 0
  useEffect(() => { if (daGuardare) guardate() })
  const chiusa = !!g.partita?.chiusa_il
  const no = g.segnalazioni.filter((s) => s.stato === 'rifiutata').length
  const caselle = g.cartella!.caselle
  const nuova = (id: number) => id > primaDi && Date.parse(g.chiamate.find((c) => c.id === id)?.il ?? '') > Date.parse(g.cartella!.il)
  const ultima = scoperte.at(-1)
  // La finestra non copre la casella di cui parla.
  const sua = ultima ?? g.segnate.find((c) => c.chiamata === premio?.chiamata)
  const f = ultima ? Math.floor(ultima.posto / 5) : 0
  // La casella non porta il numero dell'evento: si ritrova dal testo, che è unico.
  const evento = (testo: string) => eventi?.find((e) => e.testo === testo)?.id
  const attesa = (testo: string) => g.segnalazioni.some((s) => s.testo === testo && s.stato === 'attesa')
  // La conferma cade da sola se nel frattempo arriva un avviso, o l'evento succede o è già segnalato.
  const posto = !chiusa && !ultima && !premio ? caselle.findIndex((c) => c.testo === chiede && !c.chiamata && !attesa(c.testo!)) : -1
  const tocca = (fa: () => void) => chiusa ? {} : { role: 'button', tabIndex: 0, onClick: fa, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fa() } } }
  return (
    <Finestra titolo={g.palio ? `${nomePremio(g.palio)}: ${tiManca(g.manca!)}` : chiusa ? 'Tombola finita' : 'Tombola segreta'} icona="tombola" avviso className="to-telefono">
      <div className="sq-cruscotto">
        <span><Led testo={due(g.segnate.length)} alto={34} nome="Le tue" /><small>le tue</small></span>
        <span className="sq-faccia"><Icona nome={`faccina_${premio ? 'cool' : ultima ? 'oh' : chiusa && !g.premi.some((p) => p.chi === g.io) ? 'ko' : 'ok'}`} /></span>
        <span><small>chiamate</small><Led testo={due(g.chiamate.length)} alto={34} nome="Chiamate" /></span>
      </div>
      <div className="to-cartella">
        {[0, 1, 2].map((x) => <b key={x} className="to-fila">Fila {x + 1}: {g.fila(x)}/5</b>)}
        {/* Le file sono in colonna: così i testi hanno spazio. */}
        {caselle.map((_, i) => {
          const c = caselle[(i % 3) * 5 + Math.floor(i / 3)]
          return c.chiamata ? <div key={i} className={`segnata ${nuova(c.chiamata) ? 'nuova' : ''}`}><Segno /><span>{c.testo}</span></div>
            : !c.testo ? <div key={i} className="coperta" aria-label="coperta" {...tocca(apri)}>?</div>
            : attesa(c.testo) ? <div key={i} className="scoperta attesa"><Icona nome="orologio" /><span>{c.testo}</span></div>
            : <div key={i} className="scoperta" {...tocca(() => setChiede(c.testo!))}><span>{c.testo}</span></div>
        })}
      </div>
      {chiusa ? <p className="to-finita">{g.premi.some((p) => p.chi === g.io) ? `Hai vinto: ${g.premi.filter((p) => p.chi === g.io).map((p) => nomePremio(p.livello).toLowerCase()).join(', ')}` : 'Niente premi. C\'est la vie.'}</p>
        : <button className="to-successo" onClick={apri}><Icona nome="megafono" />È successo qualcosa!{no > 0 && <em className="novita">{no}</em>}</button>}
      {ultima && (
        <div className={`to-sopra ${ultima.posto % 5 < 2 ? 'giu' : ''}`} role="dialog" aria-label="Casella scoperta">
          <Finestra titolo={scoperte.length > 1 ? `${scoperte.length} caselle scoperte!` : 'Casella scoperta!'} icona="tombola" avviso chiudi={guardate}>
            <Avviso icona="attenzione" lato={48} titolo={ultima.testo}>{scoperte.length > 1 ? 'Guarda quelle gialle: erano coperte.' : 'Era coperta, è appena successo.'}
              {g.palio && g.palio < 5 && g.fila(f) <= g.palio ? ` Fila ${f + 1}: ${tiManca(g.palio + 1 - g.fila(f))} per ${ilPremio(g.palio)}.` : ''}</Avviso>
            <button onClick={guardate}>OK</button>
          </Finestra>
        </div>
      )}
      {posto >= 0 && (
        <div className={`to-sopra ${posto % 5 < 2 ? 'giu' : ''}`} role="dialog" aria-label="Segnala">
          <Finestra titolo="È successo davvero?" icona="megafono" avviso chiudi={() => setChiede(null)}>
            <Avviso icona="attenzione" lato={48} titolo={chiede!}>La segnali alla regia?</Avviso>
            {errore && <p className="errore" role="alert">{errore}</p>}
            <div className="to-risposte">
              <button disabled={invio || evento(chiede!) === undefined} onClick={async () => { if (await fai('segnala', { evento: evento(chiede!) })) setChiede(null) }}>Sì</button>
              <button onClick={() => setChiede(null)}>No</button>
            </div>
          </Finestra>
        </div>
      )}
      {premio && (
        <div className={`to-sopra grande ${sua && sua.posto % 5 < 2 ? 'giu' : ''}`} role="dialog" aria-label="Hai vinto">
          <Finestra titolo="Hai vinto" icona="tombola" avviso chiudi={() => g.festeggiati(premio.id)}>
            <Avviso icona="faccina_cool" titolo={`${nomePremio(premio.livello).toUpperCase()}!`}>{premio.primo ? '' : 'Non sei il primo: premio di consolazione. '}{vale(g.stato, premio)}{premio.gacha ? ': te lo dà la regia.' : '.'}</Avviso>
            <button onClick={() => g.festeggiati(premio.id)}>OK</button>
          </Finestra>
        </div>
      )}
    </Finestra>
  )
}

/** Solo gli eventi segreti (Mirko, 31/12), cioè quelli delle caselle coperte. Ciò che si legge sulla propria cartella si segnala da lì. */
function Elenco({ g, chiudi }: { g: MiaTombola; chiudi: () => void }) {
  const eventi = useElenco()
  const coperti = useCoperti()
  const { fai, errore, invio } = useComandoTombola('tombola_azione')
  const [cerca, setCerca] = useState('')
  const [chiede, setChiede] = useState<number | null>(null)
  const parola = cerca.trim().toLowerCase()
  const restano = coperti && eventi?.filter((e) => coperti.includes(e.id) && !g.chiamate.some((c) => c.evento === e.id) && !g.segnalazioni.some((s) => s.evento === e.id) && !g.cartella!.caselle.some((c) => c.testo === e.testo) && e.testo.toLowerCase().includes(parola))
  return (
    <Finestra titolo="Cosa è successo?" icona="megafono" avviso className="to-telefono to-elenco">
      {g.segnalazioni.length > 0 && (
        <ul className="to-mie">
          {g.segnalazioni.map((s) => (
            <li key={s.id}><Icona nome={s.stato === 'attesa' ? 'orologio' : 'no'} /><span><b>{s.testo}</b>{s.stato === 'attesa' ? 'Aspetta la regia' : 'La regia dice di no'}</span>
              <button disabled={invio} onClick={() => fai(s.stato === 'attesa' ? 'ritira' : 'letta', { segnalazione: s.id })}>{s.stato === 'attesa' ? 'Ritira' : 'OK'}</button></li>
          ))}
        </ul>
      )}
      <input value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca una parola" aria-label="Cerca una parola" />
      {errore && <p className="errore" role="alert">{errore}</p>}
      <ul className="w98-incavo scorre">
        {restano?.map((e) => e.id === chiede
          ? <li key={e.id} className="chiede"><span><b>{e.testo}</b>È successo davvero?</span><button disabled={invio} onClick={async () => { await fai('segnala', { evento: e.id }); setChiede(null); setCerca('') }}>Sì</button><button onClick={() => setChiede(null)}>No</button></li>
          : <li key={e.id}><button className="w98-piatto" onClick={() => setChiede(e.id)}>{e.testo}</button></li>)}
        {restano?.length === 0 && <li>{parola ? 'Niente con questa parola.' : 'Qui non c\'è altro.'} Quelle che leggi sulla cartella si toccano lì.</li>}
        {!restano && <li>Attendere, prego...</li>}
      </ul>
      <button className="to-successo" onClick={chiudi}>Torna alla cartella</button>
    </Finestra>
  )
}
