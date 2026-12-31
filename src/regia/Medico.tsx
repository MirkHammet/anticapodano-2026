import { useState } from 'react'
import { chiama, creaFonte, useFonte } from '../comune/diretta'
import { rileggiDiagnosi, useDiagnosi, type StatoDiagnosi } from '../comune/diagnosi'
import { usePersone } from '../comune/persone'
import { supabase } from '../comune/supabase'
import { Icona } from '../comune/win98/Win98'
import { NOMI_CAUSE, NOMI_RIMEDI, conNomi, promptEasyAde, secondi, type Analisi, type Rimedio } from '../moduli/squizz/medico'
import { accendiRimedio, leggiRegistro, visita, type Referto } from '../moduli/squizz/visita'
import { Attendi, Errore, Gruppo, Luce } from './Pezzi'

// Il medico dello Squizz, dentro Salute: accende il registro fine, fa la visita, accende e toglie i rimedi, prepara il messaggio per easy-ade.
// Solo tempi e numeri: di una domanda qui non si legge mai niente.

const referti = creaFonte(['diagnosi_referti'], async () => (await supabase.from('diagnosi_referti').select('*').order('id', { ascending: false }).limit(6)).data as Referto[] | null, { ogniMs: 8_000, raccogliMs: 200 })
const lettura = creaFonte(['squizz_stato'], async () => (await supabase.from('squizz_stato').select('lettura_s').eq('id', 1).maybeSingle()).data as { lettura_s?: number } | null, { ogniMs: 10_000, raccogliMs: 500 })

/** La pagina aperta resta quella anche cambiando scheda. */
export function useMedicoAperto(): [boolean, (v: boolean) => void] {
  const [aperto, setAperto] = useState(() => sessionStorage.getItem('regia-medico') === 'si')
  return [aperto, (v) => { sessionStorage.setItem('regia-medico', v ? 'si' : 'no'); setAperto(v) }]
}

export function ApriMedico({ apri }: { apri: () => void }) {
  const stato = useDiagnosi()
  if (!stato) return null
  return <button onClick={apri}><Icona nome="cuore" />Medico dello Squizz{stato.acceso || stato.persone.length ? ': acceso' : ''}</button>
}

function useMedicoRegia() {
  const stato = useDiagnosi()
  const { persone } = usePersone()
  const [lista] = useFonte(referti)
  const [tempi] = useFonte(lettura)
  const [errore, setErrore] = useState<string | null>(null)
  const [occupato, setOccupato] = useState(false)
  const nome = (id: string) => persone.find((p) => p.id === id)?.nome ?? 'qualcuno'
  const fai = async (cosa: () => Promise<string | null>) => {
    setOccupato(true)
    setErrore(await cosa())
    rileggiDiagnosi(); referti.ricarica(); lettura.ricarica()
    setOccupato(false)
  }
  const comanda = (azione: string, valori: Record<string, unknown> = {}) => fai(() => chiama('diagnosi_regia', { azione, valori }))
  return {
    stato, lista, nome, errore, occupato, fai, comanda, lettura_s: tempi?.lettura_s ?? 2.5,
    /** Le regole rispondono subito, da qui. Poi si chiama il modello, che sta sulla TV. */
    visita: () => fai(async () => {
      if (!stato || !await visita(stato)) return 'Il server non risponde: riprova tra poco.'
      return chiama('diagnosi_regia', { azione: 'visita' })
    }),
  }
}
type M = ReturnType<typeof useMedicoRegia>

const luce = (a: Pick<Referto, 'causa'>) => (a.causa === 'bene' ? 'verde' : a.causa === 'vuoto' || a.causa === 'nascosto' ? 'spenta' : a.causa === 'server' || a.causa === 'ignoto' ? 'rosso' : 'giallo')

/** Copia il messaggio per easy-ade. Dove gli appunti non vanno lo mostra, da copiare a mano. */
function PerEasyAde({ m, r }: { m: M; r: Referto }) {
  const [testo, setTesto] = useState<string | null>(null)
  const [copiato, setCopiato] = useState(false)
  const copia = async () => {
    let t = r.prompt
    if (!t && r.numeri.analisi && m.stato) {
      const letto = await leggiRegistro()
      t = promptEasyAde(r.numeri.analisi, letto?.dati ?? { domande: [], righe: [], errori: [] }, m.stato.rimedi, m.lettura_s, r.spiegazione && r.modello ? { nome: r.modello, dice: r.spiegazione } : null)
    }
    setTesto(t)
    // Fuori da https gli appunti non ci sono proprio.
    if (t) setCopiato(await (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => true, () => false))
  }
  return (
    <>
      <button className={r.prompt ? 'w98-principale' : ''} onClick={copia}>{copiato ? 'Copiato: incollalo su Discord' : 'Copia il messaggio per easy-ade'}</button>
      {testo && !copiato && <textarea className="medico-testo" readOnly value={testo} aria-label="Messaggio per easy-ade" onFocus={(e) => e.target.select()} />}
    </>
  )
}

function Diagnosi({ m, r, breve }: { m: M; r: Referto; breve?: boolean }) {
  const a: Analisi | undefined = r.numeri.analisi
  const ora = new Date(r.creato_il).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' })
  const rimedi = r.rimedio?.split(',').map((x) => NOMI_RIMEDI[x as Rimedio['nome']]?.toLowerCase()).filter(Boolean).join(' e ')
  const daAccendere = !r.applicato && a?.rimedi.length ? a.rimedi : null
  return (
    <>
      <p className="riga"><Luce di={luce(r)} /><b className="cresce">{NOMI_CAUSE[r.causa] ?? r.causa}</b><span>{ora}</span></p>
      <p>{conNomi(r.frase, m.nome)}</p>
      {!breve && a?.altro.map((x) => <p key={x} className="nota">{conNomi(x, m.nome)}</p>)}
      {rimedi && r.applicato && <p>Rimedio acceso: {rimedi}.</p>}
      {daAccendere && <button className="w98-principale" disabled={m.occupato} onClick={() => m.fai(async () => (await Promise.all(daAccendere.map(accendiRimedio))).find((e) => e) ?? null)}>Accendi: {rimedi || daAccendere.map((x) => NOMI_RIMEDI[x.nome].toLowerCase()).join(' e ')}</button>}
      {a?.consiglio && <p>{conNomi(a.consiglio, m.nome)}</p>}
      {r.spiegazione && <p className="medico-dice"><b>{r.modello ?? 'Il modello'} dice:</b> {conNomi(r.spiegazione, m.nome)}</p>}
      {(r.prompt || (!breve && r.causa !== 'bene' && r.causa !== 'vuoto')) && <PerEasyAde key={r.id} m={m} r={r} />}
    </>
  )
}

const acceso = (s: StatoDiagnosi) => s.acceso || s.persone.length > 0
const tuttiRimedi = ['fitto', 'leggero', 'lettura'] as const

/** Pagina intera, sul tablet. */
export function Medico({ chiudi }: { chiudi: () => void }) {
  const m = useMedicoRegia()
  const { stato, lista } = m
  if (!stato || !lista) return <><button className="largo" onClick={chiudi}>Torna a Salute</button><Attendi /></>
  const [ultimo, ...altri] = lista
  const attivo = (n: (typeof tuttiRimedi)[number]) => (n === 'lettura' ? m.lettura_s > 2.5 : Object.keys(stato.rimedi[n] ?? {}).length > 0)
  const perChi = (n: (typeof tuttiRimedi)[number]) => (n === 'lettura' ? secondi(m.lettura_s * 1000) : stato.rimedi[n]?.['*'] ? 'tutti' : quanti(Object.keys(stato.rimedi[n] ?? {})))
  const quanti = (chi: string[]) => (chi.length > 1 ? `${chi.length} telefoni` : chi.map(m.nome).join())
  const tabella = ultimo?.numeri.analisi?.pazienti ?? []
  return (
    <>
      <Errore testo={m.errore} />
      <div className="regia-colonna">
        <Gruppo titolo="Registro fine" spiega="Telefoni e TV scrivono quanto ci mette ogni domanda. Si accende e si spegne anche a partita in corso.">
          <div className="regia-due">
            <button aria-pressed={stato.acceso} disabled={m.occupato} onClick={() => m.comanda('accendi')}>Acceso</button>
            <button aria-pressed={!acceso(stato)} disabled={m.occupato} onClick={() => m.comanda('spegni')}>Spento</button>
          </div>
          {!stato.acceso && stato.persone.length > 0 && <p>Acceso solo da {quanti(stato.persone)}.</p>}
          <label className="spunta"><input type="checkbox" checked={stato.da_solo} disabled={m.occupato} onChange={(e) => m.comanda('da_solo', { si: e.target.checked })} />Accende da solo i rimedi sicuri</label>
          <p className="nota"><Luce di={stato.llm ? 'verde' : 'spenta'} /> {stato.llm ? `Sul Mac risponde ${stato.llm}` : 'Nessun modello sul Mac: bastano le regole'}</p>
        </Gruppo>
        <Gruppo titolo="Rimedi" spiega="Punti e regole restano uguali. Toccali di nuovo per toglierli.">
          {tuttiRimedi.map((n) => (
            <button key={n} aria-pressed={attivo(n)} disabled={m.occupato} onClick={() => (attivo(n) ? m.comanda('togli', { nome: n }) : m.fai(() => accendiRimedio({ nome: n, chi: ['*'], secondi: 4 })))}>{NOMI_RIMEDI[n]}{attivo(n) && `: ${perChi(n)}`}</button>
          ))}
        </Gruppo>
      </div>
      <Gruppo titolo="Cosa dice il medico" className="riempie">
        <div className="riga">
          <button className="w98-principale cresce" disabled={m.occupato} onClick={m.visita}>{m.occupato ? 'Un attimo...' : 'Visita adesso'}</button>
          <button onClick={chiudi}>Torna a Salute</button>
        </div>
        <div className="scorre medico-referto">
          {ultimo ? <Diagnosi m={m} r={ultimo} /> : <p>Accendi il registro, gioca un paio di domande e tocca Visita adesso.</p>}
          {tabella.length > 0 && (
            <table className="medico-tabella">
              <thead><tr><th>Schermo</th><th>Vista dopo</th><th>Peggio</th><th>In ritardo</th></tr></thead>
              <tbody>{tabella.map((p) => <tr key={p.sigla} className={p.lente + p.perse ? 'male' : ''}><td>{p.tv ? 'TV' : m.nome(p.chi)}</td><td>{secondi(p.arriva)}</td><td>{secondi(p.peggio)}</td><td>{p.lente + p.perse} su {p.domande + p.perse}</td></tr>)}</tbody>
            </table>
          )}
          {altri.length > 0 && <ul className="regia-lista stretta">{altri.map((r) => <li key={r.id}><Luce di={luce(r)} /><span className="cresce">{new Date(r.creato_il).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' })} <b>{NOMI_CAUSE[r.causa] ?? r.causa}</b></span></li>)}</ul>}
        </div>
      </Gruppo>
    </>
  )
}

/** Sul telefono di chi ha la regia: accendi, spegni, visita. */
export function MedicoBreve() {
  const m = useMedicoRegia()
  const { stato, lista } = m
  if (!stato) return null
  const si = acceso(stato)
  return (
    <Gruppo titolo="Medico dello Squizz" spiega="Se le domande arrivano in ritardo.">
      <Errore testo={m.errore} />
      <div className="regia-due">
        <button aria-pressed={si} disabled={m.occupato} onClick={() => m.comanda(si ? 'spegni' : 'accendi')}>{si ? 'Registro acceso' : 'Accendi il registro'}</button>
        <button disabled={m.occupato || !si} onClick={m.visita}>Visita adesso</button>
      </div>
      {si && lista?.[0] && <Diagnosi m={m} r={lista[0]} breve />}
    </Gruppo>
  )
}
