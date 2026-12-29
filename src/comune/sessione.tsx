import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { emailDaSlug, slugNome } from './slug'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config'
import type { Profilo } from './tipi'
import { Avviso, Finestra, Icona } from './win98/Win98'
import './accesso.css'

type Contesto = { sessione: Session | null; profilo: Profilo | null; esci: () => Promise<void> }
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

async function entra(nome: string, password: string): Promise<string | null> {
  const slug = slugNome(nome)
  if (!slug) return 'Scrivi il tuo nome'
  if (password.length < 6) return 'La password deve avere almeno 6 caratteri'
  const credenziali = { email: emailDaSlug(slug), password }
  const primo = await supabase.auth.signInWithPassword(credenziali)
  if (!primo.error) return null
  if (!/invalid login credentials/i.test(primo.error.message)) return RETE
  // Nome nuovo o password sbagliata: la funzione accesso crea il profilo oppure dice che il nome esiste.
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/accesso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ nome, password, invito: leggiInvito() }),
    })
    const corpo = await r.json().catch(() => ({}))
    if (!r.ok) return corpo.messaggio ?? 'Qualcosa è andato storto, riprova'
  } catch {
    return RETE
  }
  const secondo = await supabase.auth.signInWithPassword(credenziali)
  return secondo.error ? 'Profilo creato, ma l’accesso non è riuscito. Riprova.' : null
}

export function ProviderSessione({ children }: { children: ReactNode }) {
  const [sessione, setSessione] = useState<Session | null>(null)
  const [profilo, setProfilo] = useState<Profilo | null>(null)
  const [pronta, setPronta] = useState(false)
  const idUtente = sessione?.user.id

  useEffect(() => {
    leggiInvito()
    supabase.auth.getSession().then(({ data }) => {
      setSessione(data.session)
      setPronta(true)
    })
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
  return <ContestoSessione.Provider value={{ sessione, profilo, esci }}>{children}</ContestoSessione.Provider>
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
  const [nome, setNome] = useState('')
  const [password, setPassword] = useState('')
  const [vedi, setVedi] = useState(true)
  const [errore, setErrore] = useState<string | null>(null)
  const [attesa, setAttesa] = useState(false)

  async function invia(e: FormEvent) {
    e.preventDefault()
    setAttesa(true)
    setErrore(null)
    setErrore(await entra(nome, password))
    setAttesa(false)
  }

  return (
    <div className="accesso w98 w98-scrivania">
      <Finestra titolo="Benvenuto" icona="persona" avviso chiudi={false}>
        <form onSubmit={invia}>
          <div className="accesso-testata">
            <Icona nome="bicchiere" lato={64} />
            <div><h1>AC98</h1><p>{sottotitolo ?? 'Sei stato invitato.'}</p></div>
          </div>
          <p>Scegli come ti chiami e una password qualsiasi, di almeno 6 caratteri.</p>
          <label>
            Il tuo nome
            <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="username" maxLength={40} required />
          </label>
          <label>
            Password
            <span className="accesso-riga">
              <input type={vedi ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password" autoCapitalize="none" minLength={6} required />
              <button type="button" onClick={() => setVedi(!vedi)}>{vedi ? 'Nascondi' : 'Mostra'}</button>
            </span>
          </label>
          <p>Se cambi telefono rientri con lo stesso nome e la stessa password.</p>
          {errore && <p className="accesso-errore" role="alert"><Icona nome="errore" />{errore}</p>}
          <button className="w98-principale" disabled={attesa}>{attesa ? 'Entro...' : 'Entra'}</button>
        </form>
      </Finestra>
    </div>
  )
}
