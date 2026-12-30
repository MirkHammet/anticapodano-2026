import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { linkPerRientrare, useSessione } from './sessione'
import { Finestra, Icona } from './win98/Win98'

// Installazione sul telefono o sul tablet: l'app parte dall'icona e va a schermo intero.
// Chrome su Android avvisa quando si può fare (beforeinstallprompt): si tiene da parte e si usa dal nostro tasto.
// Dove non avvisa (iPhone, altri browser) il tasto spiega i passaggi. Nell'app installata non compare niente.

type EventoInstalla = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let evento: EventoInstalla | null = null
let fatta = false
const ascoltatori = new Set<() => void>()
const avvisa = () => ascoltatori.forEach((a) => a())
const iscrivi = (a: () => void) => { ascoltatori.add(a); return () => { ascoltatori.delete(a) } }

// Al caricamento del modulo, prima del primo disegno: l'evento può arrivare subito.
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); evento = e as EventoInstalla; avvisa() })
window.addEventListener('appinstalled', () => { evento = null; fatta = true; avvisa() })

export const inApp = () => ['fullscreen', 'standalone'].some((m) => matchMedia(`(display-mode: ${m})`).matches && !document.fullscreenElement)
  || (navigator as Navigator & { standalone?: boolean }).standalone === true

export function sistema(): 'ios' | 'android' | 'altro' {
  if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios'
  return /Android/i.test(navigator.userAgent) ? 'android' : 'altro'
}

function useInstalla() {
  useSyncExternalStore(iscrivi, () => `${!!evento}${fatta}`)
  const [giaMessa, setGiaMessa] = useState(false)
  const [spiega, setSpiega] = useState(false)
  useEffect(() => {
    const n = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }
    n.getInstalledRelatedApps?.().then((a) => setGiaMessa(a.length > 0), () => undefined)
  }, [])
  const installa = async () => {
    if (!evento) return setSpiega(true)
    const e = evento
    // Vale una volta sola; se serve, Chrome ne manda un altro.
    evento = null
    await e.prompt()
    if ((await e.userChoice).outcome === 'accepted') fatta = true
    avvisa()
  }
  return {
    serve: !inApp() && !fatta && (!!evento || (!giaMessa && sistema() !== 'altro')),
    installa, passaggi: spiega && <Passaggi chiudi={() => setSpiega(false)} />,
  }
}

const NASCOSTA = 'anticapodano-2026-installa-dopo'

/** Fumetto giallo da mettere in cima a una pagina. "Dopo" lo toglie: sul telefono la voce resta nel menu Start. */
export function StrisciaInstalla({ className = '' }: { className?: string }) {
  const i = useInstalla()
  const [nascosta, setNascosta] = useState(() => localStorage.getItem(NASCOSTA) === 'si')
  if (!i.serve || nascosta) return null
  return (
    <aside className={`installa ${className}`}>
      <Icona nome="telefono" /><p><b>Installa l'app</b>Si apre dall'icona, a schermo intero</p>
      <button onClick={i.installa}>Installa</button>
      <button onClick={() => { localStorage.setItem(NASCOSTA, 'si'); setNascosta(true) }}>Dopo</button>
      {i.passaggi}
    </aside>
  )
}

/** Voce del menu Start. */
export function VoceInstalla() {
  const i = useInstalla()
  if (!i.serve) return null
  return <><button role="menuitem" onClick={i.installa}><Icona nome="telefono" /><span>Installa l'app</span></button>{i.passaggi}</>
}

/** Su iPhone l'app installata non sa chi sei: si porta dietro un link per rientrare, copiato prima. */
function PortaIlNome() {
  const { profilo } = useSessione()
  const [link, setLink] = useState<string | null>(null)
  const [copiato, setCopiato] = useState(false)
  const chi = profilo?.id
  // Pronto prima del tocco: Safari lascia copiare solo subito.
  useEffect(() => { if (chi) linkPerRientrare(chi).then(setLink) }, [chi])
  return <button disabled={!link} onClick={() => navigator.clipboard.writeText(link!).then(() => setCopiato(true), () => undefined)}>{copiato ? 'Copiato' : 'Copia il mio link'}</button>
}

function Passaggi({ chiudi }: { chiudi: () => void }) {
  return createPortal(
    <div className="w98 sopra-tutto" role="dialog" aria-modal="true" aria-label="Installa l'app">
      <Finestra titolo="Installa l'app" icona="telefono" avviso chiudi={chiudi}>
        {sistema() === 'ios' ? (
          <ol className="passi">
            <li>Apri questa pagina in <b>Safari</b>.</li>
            <li>Tocca <b>Condividi</b>, il quadrato con la freccia in su.</li>
            <li>Scegli <b>Aggiungi alla schermata Home</b>, poi <b>Aggiungi</b>.</li>
            <li>Torna qui e copia il tuo link: se l'app ti chiede chi sei, tocca <b>Sono già iscritto</b> e incollalo. Vale un'ora. <PortaIlNome /></li>
          </ol>
        ) : (
          <ol className="passi">
            <li>Apri questa pagina in <b>Chrome</b> e tocca i tre puntini in alto a destra.</li>
            <li>Scegli <b>Aggiungi a schermata Home</b>, poi <b>Installa</b>.</li>
          </ol>
        )}
        {sistema() !== 'ios' && <p>L'app si ricorda di te, non devi fare altro.</p>}
        <button className="w98-principale" onClick={chiudi}>Ho capito</button>
      </Finestra>
    </div>,
    document.body,
  )
}
