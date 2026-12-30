import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { emailDaSlug, slugNome } from './slug'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config'
import type { Profilo } from './tipi'
import { Avviso, Finestra, Icona } from './win98/Win98'
import './accesso.css'

type Contesto = { sessione: Session | null; profilo: Profilo | null; esci: () => Promise<void>; /** Il link per rientrare con cui si è aperta la pagina non ha funzionato. */ erroreLink: string | null }
const ContestoSessione = createContext<Contesto | null>(null)

export function useSessione(): Contesto {
  const c = useContext(ContestoSessione)
  if (!c) throw new Error('useSessione fuori da ProviderSessione')
  return c
}

const CHIAVE_INVITO = 'anticapodano-2026-invito'

// Il codice invito arriva nel link privato (?invito=...) e resta sul telefono.
function leggiInvito(): string {
  const dalLink = new URLSearchParams(window.location.search).get('invito')
  if (dalLink) {
    localStorage.setItem(CHIAVE_INVITO, dalLink)
    const pulito = new URL(window.location.href)
    pulito.searchParams.delete('invito')
    window.history.replaceState(null, '', pulito.toString())
    return dalLink
  }
  return localStorage.getItem(CHIAVE_INVITO) ?? ''
}

const RETE = 'Il telefono non riesce a collegarsi. Controlla la rete e riprova.'

/** La chiave di questo telefono, fatta da lui la prima volta: se la rete cade a metà iscrizione, chi riprova con lo stesso nome rientra. */
const CHIAVE_TELEFONO = 'anticapodano-2026-chiave'
function chiaveTelefono(): string {
  const c = localStorage.getItem(CHIAVE_TELEFONO) ?? [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('')
  localStorage.setItem(CHIAVE_TELEFONO, c)
  return c
}

/** Chiama la funzione "accesso". Senza `corpo` la rete non c'è. */
async function chiedi(domanda: Record<string, string>): Promise<{ stato: number; corpo?: { messaggio?: string; errore?: string; gettone?: string } }> {
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/accesso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify(domanda),
    })
    return { stato: r.status, corpo: await r.json().catch(() => ({})) }
  } catch {
    return { stato: 0 }
  }
}
const STORTO = 'Qualcosa è andato storto, riprova'
async function conGettone(gettone: string): Promise<string | null> {
  const { error } = await supabase.auth.verifyOtp({ token_hash: gettone, type: 'magiclink' })
  return error ? 'Il link va bene, ma l\'accesso non è riuscito. Fattene dare un altro.' : null
}

/** Solo il nome, niente password. `preso`: esiste già e questo telefono non è il suo. */
async function entra(nome: string): Promise<{ errore: string | null; preso?: boolean }> {
  const slug = slugNome(nome)
  if (!slug) return { errore: 'Scrivi il tuo nome' }
  const chiave = chiaveTelefono()
  const { stato, corpo } = await chiedi({ nome, chiave, invito: leggiInvito() })
  if (!corpo) return { errore: RETE }
  if (corpo.gettone) return { errore: await conGettone(corpo.gettone) }
  if (stato !== 200 && corpo.errore !== 'esiste') return { errore: corpo.messaggio ?? STORTO }
  const { error } = await supabase.auth.signInWithPassword({ email: emailDaSlug(slug), password: chiave })
  if (!error) return { errore: null }
  if (!/invalid login credentials/i.test(error.message)) return { errore: RETE }
  return stato === 200 ? { errore: STORTO } : { errore: corpo.messaggio ?? STORTO, preso: true }
}

/** Il codice dentro un link per rientrare, o il codice da solo. */
const codiceDa = (testo: string) => testo.match(/ingresso=([0-9a-f]{64})/)?.[1] ?? testo.trim().match(/^[0-9a-f]{64}$/)?.[0] ?? null
/** Il link personale vale una volta sola: chi era entrato su questo telefono lascia il posto. */
async function rientra(testo: string): Promise<string | null> {
  const codice = codiceDa(testo)
  if (!codice) return 'Questo non è un link per rientrare. Copialo tutto intero.'
  const { corpo } = await chiedi({ ingresso: codice })
  return !corpo ? RETE : corpo.gettone ? conGettone(corpo.gettone) : corpo.messaggio ?? STORTO
}
/** Il codice arrivato nel link (?ingresso=...), tolto subito dall'indirizzo. */
const ingressoDalLink = (() => {
  const u = new URL(window.location.href)
  const codice = u.searchParams.get('ingresso')
  if (!codice) return null
  u.searchParams.delete('ingresso')
  window.history.replaceState(null, '', u.toString())
  return codice
})()
let ingresso: Promise<string | null> | null = null

/** Un link per rientrare: la regia lo fa per chiunque, ognuno per sé. Vale un'ora e una volta sola, e annulla quello di prima. */
export async function linkPerRientrare(chi: string): Promise<string | null> {
  const { data } = await supabase.rpc('ingresso_crea', { chi })
  return data ? `${new URL(import.meta.env.BASE_URL, window.location.origin).href}?ingresso=${data}` : null
}

export function ProviderSessione({ children }: { children: ReactNode }) {
  const [sessione, setSessione] = useState<Session | null>(null)
  const [profilo, setProfilo] = useState<Profilo | null>(null)
  const [pronta, setPronta] = useState(false)
  const [erroreLink, setErroreLink] = useState<string | null>(null)
  const idUtente = sessione?.user.id

  useEffect(() => {
    leggiInvito()
    const parti = async () => {
      if (ingressoDalLink) setErroreLink(await (ingresso ??= rientra(ingressoDalLink)))
      const { data } = await supabase.auth.getSession()
      setSessione(data.session)
      setPronta(true)
    }
    parti()
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessione(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // Con la rete ballerina il profilo può non arrivare al primo colpo: si riprova finché c'è.
  useEffect(() => {
    if (!idUtente) {
      setProfilo(null)
      return
    }
    let vivo = true
    let t: number | undefined
    const carica = async () => {
      const { data } = await supabase.from('profili').select('id, nome, slug, ruolo').eq('id', idUtente).maybeSingle()
      if (!vivo) return
      if (data) setProfilo(data as Profilo)
      else t = window.setTimeout(carica, 2_500)
    }
    carica()
    return () => {
      vivo = false
      clearTimeout(t)
    }
  }, [idUtente])

  // scope 'local': esce solo da questo dispositivo, non dalla TV aperta con lo stesso nome.
  const esci = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' })
  }, [])

  if (!pronta) return <Attesa />
  return <ContestoSessione.Provider value={{ sessione, profilo, esci, erroreLink }}>{children}</ContestoSessione.Provider>
}

export function Attesa() {
  return <div className="accesso w98 w98-scrivania"><Finestra titolo="Anticapodano" icona="computer" avviso chiudi={false}><Avviso icona="orologio" titolo="Attendere, prego..." /></Finestra></div>
}

/** Mostra i figli solo a chi è entrato; con soloStaff, solo alla regia. */
export function Cancello({ soloStaff, sottotitolo, children }: { soloStaff?: boolean; sottotitolo?: string; children: ReactNode }) {
  const { sessione, profilo, esci } = useSessione()
  if (!sessione) return <SchermoAccesso sottotitolo={sottotitolo} />
  if (!profilo) return <Attesa />
  if (soloStaff && profilo.ruolo !== 'staff') {
    return (
      <div className="accesso w98 w98-scrivania">
        <Finestra titolo="Accesso negato" icona="lucchetto" avviso chiudi={false}>
          <Avviso icona="no" titolo="Solo per la regia">Questa pagina non fa per te.</Avviso>
          <button className="w98-ok" onClick={esci}>Esci</button>
        </Finestra>
      </div>
    )
  }
  return <>{children}</>
}

function SchermoAccesso({ sottotitolo }: { sottotitolo?: string }) {
  const { erroreLink } = useSessione()
  const [nome, setNome] = useState('')
  const [link, setLink] = useState('')
  const [preso, setPreso] = useState(!!erroreLink)
  const [errore, setErrore] = useState<string | null>(erroreLink)
  const [attesa, setAttesa] = useState(false)

  const prova = (cosa: () => Promise<string | null>) => async (e: FormEvent) => {
    e.preventDefault()
    setAttesa(true)
    setErrore(null)
    setErrore(await cosa())
    setAttesa(false)
  }

  return (
    <div className="accesso w98 w98-scrivania">
      <Finestra titolo="Benvenuto" icona="persona" avviso chiudi={false}>
        {!preso && <div className="accesso-testata">
          <Icona nome="bicchiere" lato={64} />
          <div><h1>AC98</h1><p>{sottotitolo ?? 'Sei stato invitato.'}</p></div>
        </div>}
        <form onSubmit={prova(async () => { const r = await entra(nome); setPreso(!!r.preso); return r.errore })}>
          <label>
            Come ti chiami?
            <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="nickname" maxLength={40} required />
          </label>
          {!preso && <p>Niente password: questo telefono si ricorda di te.</p>}
          {errore && <p className="accesso-errore" role="alert"><Icona nome="errore" />{errore}</p>}
          <button className="w98-principale" disabled={attesa}>{attesa ? 'Entro...' : 'Entra'}</button>
        </form>
        {preso ? (
          <form onSubmit={prova(() => rientra(link))}>
            <label>
              Il tuo link per rientrare
              <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Incollalo qui" autoComplete="off" autoCapitalize="none" required />
            </label>
            <button disabled={attesa}>Rientra col link</button>
          </form>
        ) : <button type="button" className="w98-piatto accesso-gia" onClick={() => setPreso(true)}>Sono già iscritto, ma con un altro telefono</button>}
      </Finestra>
    </div>
  )
}
