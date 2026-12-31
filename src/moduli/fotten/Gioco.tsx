import { useEffect, useMemo, useRef, useState } from 'react'
import { adesso } from '../../comune/orologio'
import { useGenerale } from '../../comune/musica'
import { useSerata } from '../../comune/serata'
import { supabase } from '../../comune/supabase'
import { comandaFotten, type Accesso, type Torneo } from './motore'
import { cambiaPonte, mandaRisultati, ponte, segnaRisultato } from './ponte'

/** Dopo tanto silenzio il gioco si ricarica; ogni volta che non basta si aspetta il doppio. */
const SILENZIO_MS = 30_000
const SILENZIO_MASSIMO_MS = 240_000
/** Senza notizie si smette di credere che si stia combattendo. */
const FERMO_MS = 15_000
const BATTITO_MS = 10_000
/** Spotify deve tacere prima che il gioco cominci a suonare. */
const ATTACCO_MS = 1_500

/** Il gioco di Zan in un riquadro che resta sempre acceso, anche sotto il tabellone. Parla con noi solo a messaggi. */
export function Gioco({ torneo, accesso }: { torneo: Torneo; accesso: Accesso & { indirizzo: string } }) {
  const { serata } = useSerata()
  const generale = useGenerale()
  const { stato, attuale, numero } = torneo
  const riquadro = useRef<HTMLIFrameElement>(null)
  const [giro, setGiro] = useState(0)
  const falliti = useRef(0)
  const inGioco = stato.fase === 'gioco'
  const [attacca, setAttacca] = useState(false)
  /** Un gioco appena ricaricato non sa che quell'incontro è già finito: si va dritti al tabellone. */
  const [caricato, setCaricato] = useState(adesso)
  const superato = inGioco && !!stato.torna_il && attuale?.stato === 'fatto' && Date.parse(attuale.giocato_il!) < caricato
  useEffect(() => { if (superato) comandaFotten('tabellone') }, [superato])
  useEffect(() => {
    if (!inGioco) return setAttacca(false)
    const t = window.setTimeout(() => setAttacca(true), ATTACCO_MS)
    return () => clearTimeout(t)
  }, [inGioco])

  const { url, origine } = useMemo(() => { const u = new URL('?hub=1', accesso.indirizzo); return { url: u.href, origine: u.origin } }, [accesso.indirizzo])
  const messaggio = JSON.stringify({
    fonte: 'anticapodano', v: 1, tipo: 'stato', prova: !!serata?.prova,
    scena: inGioco && attacca && !superato ? 'gioco' : 'riposo', volume: Math.round(stato.volume * generale), giocatori: accesso.giocatori ?? [],
    incontro: attuale && !stato.libera ? { id: attuale.id, tentativo: attuale.tentativo, numero: numero(attuale), lati: [attuale.a, attuale.b] } : null,
  })
  const daDire = useRef(messaggio)
  daDire.current = messaggio
  const davanti = useRef(inGioco)
  davanti.current = inGioco
  const manda = useRef<(m: unknown) => void>(() => undefined)
  manda.current = (m) => riquadro.current?.contentWindow?.postMessage(m, origine)

  useEffect(() => { manda.current(JSON.parse(messaggio)) }, [messaggio])
  // Senza il fuoco della tastiera il gioco si ferma e tace.
  const fuoco = () => { if (davanti.current && document.activeElement !== riquadro.current) riquadro.current?.focus() }
  useEffect(() => { if (inGioco) fuoco(); else riquadro.current?.blur() }, [inGioco])

  const chiave = `${stato.ricarica}.${giro}`
  useEffect(() => {
    setCaricato(adesso())
    let ultimo = Date.now()
    let detto = ''
    let dettoIl = 0
    const riferisci = () => {
      const { stanza, schermo, occupata, suono } = ponte()
      const dire = JSON.stringify([stanza, schermo, occupata, suono])
      if (dire === detto && Date.now() - dettoIl < BATTITO_MS) return
      detto = dire
      dettoIl = Date.now()
      supabase.rpc('fotten_tv_dice', { stanza, schermo, occupata, suono }).then(({ error }) => { if (error) detto = '' }, () => { detto = '' })
    }
    const senti = (e: MessageEvent) => {
      const m = e.data
      if (e.source !== riquadro.current?.contentWindow || e.origin !== origine || m?.fonte !== 'fotten' || m.v !== 1) return
      ultimo = Date.now()
      falliti.current = 0
      if (m.tipo === 'gioco') {
        cambiaPonte({ vivo: true, stanza: /^[A-Z]{4}$/.test(m.stanza) ? m.stanza : null, schermo: m.schermo ? String(m.schermo) : null, occupata: !!m.occupata, suono: m.suono !== false })
        manda.current(JSON.parse(daDire.current))
        fuoco()
        riferisci()
      } else if (m.tipo === 'risultato' && typeof m.partita === 'string') {
        const { fonte: _f, v: _v, tipo: _t, ...dati } = m
        segnaRisultato(dati)
        manda.current({ fonte: 'anticapodano', v: 1, tipo: 'ricevuto', partita: m.partita })
      }
    }
    window.addEventListener('message', senti)
    const t = window.setInterval(() => {
      const zitto = Date.now() - ultimo
      if (zitto > FERMO_MS) cambiaPonte({ vivo: false, occupata: false })
      if (zitto > Math.min(SILENZIO_MASSIMO_MS, SILENZIO_MS * 2 ** falliti.current)) { falliti.current++; setGiro((g) => g + 1) }
    }, 1_000)
    return () => { window.removeEventListener('message', senti); clearInterval(t); cambiaPonte(null) }
  }, [origine, chiave])

  // Risultati rimasti in sospeso da prima, per esempio dopo aver ricaricato la pagina.
  useEffect(() => { mandaRisultati() }, [])

  return <iframe key={chiave} ref={riquadro} className="ft-gioco" src={url} aria-label="Fotten" allow="autoplay; gamepad; fullscreen; screen-wake-lock" />
}
