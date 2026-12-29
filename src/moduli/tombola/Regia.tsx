import { useState } from 'react'
import { oraItaliana } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { useSerata } from '../../comune/serata'
import { useCoda, consegna } from '../../regia/Coda'
import { useComando } from '../../regia/comando'
import { Conferma } from '../../regia/Conferma'
import { Attendi, Errore, Gruppo, Luce } from '../../regia/Pezzi'
import { lire, migliaia } from '../squizz/motore'
import { LIVELLI, conta, daConfermare, ilPremio, inPalio, insieme, nomePremio, quanto, useComandoTombola, useElenco, usePresenti, useTombola, type Chiamata, type StatoTombola, type Tombola } from './motore'

type Fai = (azione: string, valori?: Record<string, unknown>) => Promise<boolean>
const IN_GIOCO = [30, 40, 60, 80]
const COPERTE = [['provocabili', 'Provocabili'], ['tutte', 'Tutte'], ['nessuna', 'Nessuna']] as const

/** Chi tiene la regia gioca: qui si vede l'elenco comune, mai chi ha cosa né quali caselle sono coperte. */
export default function Regia() {
  const [t] = useTombola()
  const { fai, errore } = useComandoTombola('tombola_regia')
  const [regole, setRegole] = useState(false)
  if (!t) return <Attendi />
  return (
    <>
      <Errore testo={errore} />
      {!t.partita ? <Consegna t={t} fai={fai} /> : regole ? <Premi t={t} fai={fai} chiudi={() => setRegole(false)} /> : <InCorso t={t} fai={fai} apri={() => setRegole(true)} />}
    </>
  )
}

function Consegna({ t, fai }: { t: Tombola; fai: Fai }) {
  const { persone } = usePersone()
  const presenti = usePresenti()
  const { comanda } = useComando()
  const pronti = persone.filter((p) => presenti.includes(p.id)).length
  const eventi = t.materiale?.eventi ?? 0
  return (
    <>
      <Gruppo className="riempie" titolo={`Consegna: ${pronti === 1 ? '1 telefono pronto' : `${pronti} telefoni pronti`} su ${persone.length}`} spiega="Falla quando ci sono quasi tutti. In TV parte la consegna, sui telefoni arriva la cartella.">
        <ul className="regia-lista stretta scorre">
          {persone.map((p) => { const si = presenti.includes(p.id); return <li key={p.id}><Luce di={si ? 'verde' : 'spenta'} /><b>{p.nome}</b><span className="cresce">{si ? 'telefono collegato' : 'telefono spento o in tasca'}</span></li> })}
        </ul>
        <button className="w98-principale" disabled={!pronti || eventi < 15} onClick={async () => { if (await fai('consegna')) comanda({ modulo: 'tombola' }) }}>Consegna le cartelle a {conta(pronti, 'persona', 'persone')}</button>
        <p className="nota">Chi manca riceve la sua appena entra, con le chiamate già segnate. {eventi < 15 ? `Eventi caricati: ${eventi}, ne servono almeno 15.` : `Eventi caricati: ${eventi}, ${t.materiale!.provocabili} si possono provocare.`}</p>
      </Gruppo>
      <Regole t={t} fai={fai} />
    </>
  )
}

function Regole({ t, fai }: { t: Tombola; fai: Fai }) {
  const s = t.stato
  const cambia = <K extends 'attivi' | 'punti' | 'lire'>(cosa: K, l: number, v: StatoTombola[K][number]) => fai('imposta', { [cosa]: s[cosa].map((x, i) => (i === l - 1 ? v : x)) })
  const scelte = (base: number[], ora: number) => [...new Set([...base, ora])].sort((a, b) => a - b)
  return (
    <Gruppo titolo="Premi e regole" spiega="Ogni premio va a chi ci arriva per primo. A pari chiamata, a tutti.">
      <ul className="regia-lista stretta">
        {LIVELLI.map((l) => (
          <li key={l}>
            <label className="spunta cresce"><input type="checkbox" checked={s.attivi[l - 1]} onChange={(e) => cambia('attivi', l, e.target.checked)} />{nomePremio(l)}</label>
            <select aria-label={`Punti: ${nomePremio(l)}`} value={s.punti[l - 1]} onChange={(e) => cambia('punti', l, Number(e.target.value))}>{scelte([0, 1, 2, 3, 4, 5, 6, 8, 10], s.punti[l - 1]).map((x) => <option key={x} value={x}>{conta(x, 'punto', 'punti')}</option>)}</select>
            <select className="lire" aria-label={`Lire: ${nomePremio(l)}`} value={s.lire[l - 1]} onChange={(e) => cambia('lire', l, Number(e.target.value))}>{scelte([0, 5_000, 10_000, 15_000, 20_000, 30_000, 50_000], s.lire[l - 1]).map((x) => <option key={x} value={x}>{lire(x)}</option>)}</select>
          </li>
        ))}
        <li>
          <span className="cresce">Chi la fa dopo</span>
          <select aria-label="Punti: tombola dopo il primo" value={s.dopo} onChange={(e) => fai('imposta', { dopo: Number(e.target.value) })}>{scelte([0, 1, 2, 3, 4, 5], s.dopo).map((x) => <option key={x} value={x}>{conta(x, 'punto', 'punti')}</option>)}</select>
          <span className="to-vuoto" />
        </li>
      </ul>
      <label className="spunta"><input type="checkbox" checked={s.gacha} onChange={(e) => fai('imposta', { gacha: e.target.checked })} />Un gacha al primo terno di ogni cartella</label>
      {t.partita ? <p className="nota">In gioco {t.partita.eventi} eventi, coperte {s.coperte === 'provocabili' ? 'le caselle provocabili' : s.coperte === 'tutte' ? 'tutte le caselle' : 'nessuna'}. Non si cambia più: le cartelle sono già in giro.</p> : (
        <>
          <div className="scelta" role="group" aria-label="Caselle coperte"><span>Caselle coperte</span><div>{COPERTE.map(([id, nome]) => <button key={id} aria-pressed={s.coperte === id} onClick={() => fai('imposta', { coperte: id })}>{nome}</button>)}</div></div>
          <div className="scelta" role="group" aria-label="Eventi in gioco"><span>Eventi in gioco</span><div>{scelte(IN_GIOCO, s.eventi).map((n) => <button key={n} aria-pressed={s.eventi === n} onClick={() => fai('imposta', { eventi: n })}>{n}</button>)}</div></div>
        </>
      )}
    </Gruppo>
  )
}

/** Le segnalazioni dei telefoni: finché non si conferma non succede niente. Anche sulla regia tascabile. */
export function DaConfermare({ breve }: { breve?: boolean }) {
  const [t] = useTombola()
  const { fai, errore, invio } = useComandoTombola('tombola_regia')
  const { nome } = usePersone()
  const attese = daConfermare(t)
  if (breve && !attese.length) return null
  return (
    <Gruppo className="to-conferme" titolo={`${breve ? 'Tombola, da' : 'Da'} confermare: ${attese.length}`} spiega="Segnalati dai telefoni. In TV vanno solo se confermi.">
      <Errore testo={errore} />
      {attese.length ? (
        <ul className="regia-lista scorre">
          {attese.map((a) => (
            <li key={a.evento}><span className="cresce"><b>{a.testo}</b><small>{insieme(a.chi.map(nome))}, alle {oraItaliana(Date.parse(a.il))}</small></span>
              <button className="w98-principale" disabled={invio} onClick={() => fai('conferma', { evento: a.evento })}>Conferma</button><button className="pericolo" disabled={invio} onClick={() => fai('rifiuta', { evento: a.evento })}>No</button></li>
          ))}
        </ul>
      ) : <p>Niente: chi vede succedere qualcosa lo segnala dal telefono.</p>}
    </Gruppo>
  )
}

function InCorso({ t, fai, apri }: { t: Tombola; fai: Fai; apri: () => void }) {
  const eventi = useElenco()
  const { nome } = usePersone()
  const { serata } = useSerata()
  const { comanda } = useComando()
  const [cerca, setCerca] = useState('')
  const palio = inPalio(t)
  const chiusa = !!t.partita!.chiusa_il
  const attese = daConfermare(t)
  const parola = cerca.trim().toLowerCase()
  const restano = eventi?.filter((e) => !t.chiamate.some((c) => c.evento === e.id) && !attese.some((a) => a.evento === e.id)) ?? []
  const trovati = restano.filter((e) => e.testo.toLowerCase().includes(parola))
  /** I premi vinti con questa chiamata; quelli dopo si ricontano da soli. */
  const toglie = (c: Chiamata) => [true, false].flatMap((primo) => LIVELLI.flatMap((l) => {
    const chi = t.premi.filter((p) => p.chiamata === c.id && p.livello === l && p.primo === primo).map((p) => nome(p.chi))
    return chi.length ? [`${!primo && l === 2 ? 'il gacha' : ilPremio(l)} a ${insieme(chi)}`] : []
  }))
  return (
    <>
      <div className="regia-colonna">
        <DaConfermare />
        <Gruppo className="riempie" titolo={`Chiama tu: ne restano ${restano.length}`} spiega="Cerca l'evento e toccalo: si segna da solo su tutte le cartelle che ce l'hanno. Chi ce l'ha non lo vedi.">
          <input value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca una parola" aria-label="Cerca una parola" />
          <ul className="regia-lista scorre">
            {chiusa ? <li>La tombola è chiusa. Per chiamare ancora riaprila da "Premi e regole".</li>
              : trovati.map((e) => <li key={e.id}><span className="cresce">{e.testo}</span><Conferma testo="È successo" domanda="Lo annuncio?" fai={async () => { if (await fai('chiama', { evento: e.id })) setCerca('') }} /></li>)}
            {!chiusa && eventi && !trovati.length && <li>{parola ? 'Niente con questa parola.' : 'È già successo tutto.'}</li>}
          </ul>
        </Gruppo>
      </div>
      <div className="regia-colonna">
        <Gruppo titolo={chiusa ? 'Tombola finita' : 'Tombola in corso'} spiega="Il recap mostra in TV gli eventi successi e quanto manca a ognuno.">
          <div className="mi-comandi"><button aria-pressed={serata?.modulo === 'tombola'} onClick={() => comanda({ modulo: 'tombola' })}>Recap in TV</button><button onClick={apri}>Premi e regole</button></div>
        </Gruppo>
        <Gruppo titolo="Premi" spiega="Giallo quello che si gioca adesso, verdi quelli vinti.">
          <ul className="regia-lista to-premi">
            {LIVELLI.filter((l) => t.stato.attivi[l - 1]).map((l) => {
              const vinti = t.premi.filter((p) => p.livello === l && (p.primo || l === 5))
              return <li key={l}><Luce di={vinti.length ? 'verde' : l === palio ? 'giallo' : 'spenta'} /><b>{nomePremio(l)}</b><span className="cresce to-taglia">{vinti.length ? vinti.map((p) => nome(p.chi)).join(', ') : l === palio ? 'in palio adesso' : ''}</span></li>
            })}
          </ul>
        </Gruppo>
        <Gruppo className="riempie" titolo={`Chiamate fatte: ${t.chiamate.length}`} spiega="Annullare toglie segni, punti, lire e i gacha non ancora consegnati.">
          <ul className="regia-lista stretta scorre">
            {[...t.chiamate].reverse().map((c) => {
              const via = toglie(c)
              return <li key={c.id} className="to-chiamata"><span className="cresce to-taglia">{oraItaliana(Date.parse(c.il))} {c.testo}</span><Conferma testo="Annulla" domanda={`Annullo? Tolgo ${insieme([conta(c.quante, 'segno', 'segni'), ...via])}`} fai={() => fai('annulla', { chiamata: c.id })} /></li>
            })}
            {!t.chiamate.length && <li>Ancora niente.</li>}
          </ul>
        </Gruppo>
      </div>
    </>
  )
}

function Premi({ t, fai, chiudi }: { t: Tombola; fai: Fai; chiudi: () => void }) {
  const { nome } = usePersone()
  const coda = useCoda()
  const [errore, setErrore] = useState<string | null>(null)
  const s = t.stato
  const vinti = [...t.premi].reverse()
  return (
    <>
      <div className="riga largo"><button onClick={chiudi}>Torna alle chiamate</button></div>
      <Regole t={t} fai={fai} />
      <div className="regia-colonna">
        <Gruppo className="riempie" titolo={`Premi vinti: ${vinti.length}`} spiega="Se annulli una chiamata i premi si ricontano. Il gacha torna indietro solo se non l'hai ancora consegnato.">
          <Errore testo={errore} />
          <ul className="regia-lista to-vinti scorre">
            {vinti.map((p) => {
              const { punti, lire: soldi } = quanto(s, p)
              const attesa = p.gacha && coda.find((g) => g.gioco === 'tombola' && g.profilo_id === p.chi)
              return <li key={p.id}><b>{nomePremio(p.livello)}</b><span className="cresce">{nome(p.chi)}<small>{p.primo ? `${conta(punti, 'punto', 'punti')} e ${migliaia(soldi)} lire` : p.livello === 5 ? `${conta(punti, 'punto', 'punti')} di consolazione` : 'dopo il primo: solo il gacha'}</small></span>
                {attesa ? <button onClick={async () => setErrore(await consegna([attesa.id]))}>Dai il gacha</button> : p.gacha && <span>gacha dato</span>}</li>
            })}
            {!vinti.length && <li>Ancora nessuno.</li>}
          </ul>
        </Gruppo>
        <Gruppo titolo={`Fine, con ${conta(t.segni.length, 'cartella', 'cartelle')} in giro`} spiega="Non si chiude da sola: va avanti anche dopo la mezzanotte. Tombola solo con la cartella piena.">
          <div className="regia-due">
            {t.partita!.chiusa_il ? <button onClick={() => fai('riapri')}>Riapri la tombola</button> : <Conferma testo="Chiudi adesso" domanda="La chiudo?" fai={() => fai('chiudi')} />}
            <Conferma className="pericolo" testo="Azzera tutto" domanda="Cancello tutto?" fai={async () => { if (await fai('azzera')) chiudi() }} />
          </div>
        </Gruppo>
      </div>
    </>
  )
}
