import { direttaViva } from '../../comune/collegamento'
import { registra, scrivi } from '../../comune/diagnosi'
import { adesso, oraVera } from '../../comune/orologio'

// Prende i tempi di una domanda su questo schermo: quando il server l'ha aperta, quando è arrivata e da che strada, quando si è vista davvero.
// Solo numeri: mai testo, opzioni o risposte. Col registro spento ogni funzione torna subito.

/** Da che strada è arrivata la domanda. paracadute = la diretta tardava e lo schermo è andato a prendersela. */
export type Strada = 'diretta' | 'lettura' | 'paracadute' | 'spinta' | 'inizio'
export type Misura = {
  /** Da che strada è arrivata. */
  come: Strada
  /** Ms tra l'apertura sul server e l'arrivo, e tra l'apertura e il disegno sullo schermo. */
  arriva: number
  vista: number | null
  /** Ms che mancavano al via quando si è vista. Negativo = si poteva già rispondere, tempo perso. */
  margine: number | null
  /** Ritardo del messaggio in diretta, anche se è arrivato dopo un'altra strada. null = mai arrivato. */
  diretta: number | null
  /** La lettura più lenta e quante non sono arrivate. */
  lettura: number | null
  letture_perse: number
  /** Solo TV: quanto ci mette il server ad aprire o chiudere una domanda, e quanto dopo il dovuto si è aperta questa. */
  spinta: number | null
  apertura: number | null
  /** Dal tocco alla conferma del server, e quante volte si è mandata. */
  risposta: number | null
  tentativi: number
  /** La pausa più lunga in cui lo schermo non ha fatto niente: telefono in affanno. */
  blocco: number
  /** Lo schermo era spento o su un'altra app quando la domanda è arrivata. */
  nascosto: boolean
  /** Quante volte sono cadute rete e diretta. */
  rete_giu: number
  diretta_giu: number
  immagine: number | null
  /** Solo TV: ms per avere pronto il brano; null = non serviva. */
  brano: number | null
  /** Tipo di rete detto dal telefono, dove si sa. */
  rete: string | null
  /** Marca e browser, niente di più. */
  telefono: string
}

let ora: { id: number; nata: number; inizia: number; m: Misura } | null = null
let tic: number | undefined
let prima = 0
let blocco = 0
let nascostoIl = -Infinity
let cadute = { rete: 0, diretta: 0 }
let ultimaSpinta: number | null = null
let viva = true

const rete = () => {
  const c = (navigator as { connection?: { type?: string; effectiveType?: string } }).connection
  return c ? [c.type, c.effectiveType].filter(Boolean).join(' ') || null : null
}
const telefono = () => {
  const u = navigator.userAgent
  return `${/iPhone|iPad/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : 'altro'} ${/CriOS|Chrome/.test(u) ? 'Chrome' : /Firefox/.test(u) ? 'Firefox' : /Safari/.test(u) ? 'Safari' : ''}`.trim()
}

/** Parte con lo schermo dello Squizz e finisce con lui. */
export function accendiSonda(): () => void {
  prima = performance.now()
  tic = window.setInterval(() => {
    const t = performance.now()
    if (document.visibilityState === 'visible') blocco = Math.max(blocco, t - prima - 200)
    else nascostoIl = t
    prima = t
    if (viva && !direttaViva()) cadute.diretta++
    viva = direttaViva()
  }, 200)
  const giu = () => { cadute.rete++ }
  const cambia = () => { nascostoIl = performance.now(); prima = performance.now() }
  window.addEventListener('offline', giu)
  document.addEventListener('visibilitychange', cambia)
  return () => {
    clearInterval(tic)
    window.removeEventListener('offline', giu)
    document.removeEventListener('visibilitychange', cambia)
    chiudi()
  }
}

/** La domanda è arrivata. `nata` = quando il server l'ha aperta, `dovuta` = quando doveva aprirla, tutto sull'ora della festa. */
export function domandaArrivata(id: number, inizia: number, nata: number, dovuta: number | null, come: Strada) {
  if (ora?.id === id) return
  chiudi()
  if (!registra() || come === 'inizio') return
  const t = adesso()
  ora = {
    id, nata, inizia,
    m: {
      come, arriva: Math.round(t - nata), vista: null, margine: null, diretta: null, lettura: null, letture_perse: 0, spinta: ultimaSpinta, apertura: dovuta === null ? null : Math.round(nata - dovuta),
      risposta: null, tentativi: 0, blocco: 0, nascosto: document.visibilityState !== 'visible' || performance.now() - nascostoIl < 3_000, rete_giu: 0, diretta_giu: 0, immagine: null, brano: null,
      rete: rete(), telefono: telefono(),
    },
  }
  blocco = 0
  cadute = { rete: 0, diretta: 0 }
  // Due fotogrammi dopo il disegno è davvero sullo schermo.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (ora?.id !== id) return
    ora.m.vista = Math.round(adesso() - nata)
    ora.m.margine = Math.round(inizia - adesso())
  }))
}
/** Il messaggio in diretta di una domanda nuova: `scritta` è l'ora vera del server. */
export function direttaArrivata(id: number, scritta: string | undefined) {
  if (ora?.id === id && ora.m.diretta === null && scritta) ora.m.diretta = Math.max(0, Math.round(oraVera() - Date.parse(scritta)))
}
export function lettura(ms: number, ok: boolean) {
  if (!ora) return
  if (ok) ora.m.lettura = Math.round(Math.max(ora.m.lettura ?? 0, ms))
  else ora.m.letture_perse++
}
export function spinta(ms: number) { ultimaSpinta = Math.round(ms) }
export function risposta(id: number, ms: number, tentativi: number) {
  if (ora?.id === id) Object.assign(ora.m, { risposta: Math.round(ms), tentativi })
}
export function pronto(cosa: 'immagine' | 'brano', id: number, ms: number) {
  if (ora?.id === id) ora.m[cosa] = Math.round(ms)
}
const finite = new Set<() => void>()
/** Avvisa quando una domanda misurata finisce: sulla TV fa partire la visita del medico, senza dipendere dalla diretta. */
export const suFinita = (f: () => void) => { finite.add(f); return () => { finite.delete(f) } }
/** Domanda finita: la misura va nel registro. */
export function chiudi(id?: number) {
  if (!ora || (id !== undefined && ora.id !== id)) return
  finite.forEach((f) => f())
  scrivi({ tipo: 'domanda', round: ora.id, dati: { ...ora.m, blocco: Math.round(blocco), rete_giu: cadute.rete, diretta_giu: cadute.diretta } })
  ora = null
}
