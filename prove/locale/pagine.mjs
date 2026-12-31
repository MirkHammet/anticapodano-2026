// Le pagine vere senza browser: girano in jsdom col database finto. Si vedono testi, tasti e tempi, non la grafica. Lo usano orologio.mjs e audio.mjs.
// DIRETTA=si imita anche Realtime, come in attrezzi.mjs.
import { createHmac } from 'node:crypto'
import { JSDOM, VirtualConsole } from 'jsdom'
import { build } from 'vite'

export const API = `http://localhost:${process.env.PORTA_API ?? 3111}`
const BASE = 'http://localhost:4173/anticapodano-2026/'
export let falliti = 0
const avvio = Date.now()
export const esito = (nome, ok, extra = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', nome, extra, `[${Math.round((Date.now() - avvio) / 1000)} s]`) }
export const pausa = (ms) => new Promise((r) => setTimeout(r, ms))
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const scade = Math.floor(Date.now() / 1000) + 7200
export const chi = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const gettone = (id) => {
  const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', exp: scade })}`
  return `${corpo}.${createHmac('sha256', process.env.SEGRETO ?? 'x').update(corpo).digest('base64url')}`
}
export const testa = (n = 0) => ({ 'content-type': 'application/json', authorization: `Bearer ${gettone(chi(n))}` })
export const leggi = async (percorso) => (await fetch(`${API}/${percorso}`, { headers: testa() })).json()
/** Falso se il server ha detto di no. */
export const rpc = async (funzione, corpo, n) => (await fetch(`${API}/rpc/${funzione}`, { method: 'POST', headers: testa(n), body: JSON.stringify(corpo) })).ok

const pacchetto = async (pagina) => {
  const r = await build({ logLevel: 'silent', define: { 'process.env.NODE_ENV': '"production"' }, build: { write: false, minify: false, cssCodeSplit: false, modulePreload: false,
    rollupOptions: { input: `src/${pagina}/main.tsx`, output: { format: 'iife', codeSplitting: false } } } })
  // Un pacchetto unico non sa da che indirizzo viene: senza, l'operaio dei suoni non partirebbe.
  return [r].flat()[0].output.find((x) => x.type === 'chunk').code.replaceAll('"" + {}.url', 'location.href')
}
export const [ospiti, regiaJs, tvJs] = await Promise.all(['ospiti', 'regia', 'tv'].map(pacchetto))

// ---------- Realtime finto: quanto basta a un canale che ascolta tutto lo schema
const collegati = new Set()
/** Quanto tarda ogni avviso, in millisecondi. Infinity = la diretta sembra viva ma non porta più niente. */
export const diretta = { ritardo: 0 }
class Filo {
  constructor() { this.canali = new Map(); this.readyState = 0; setTimeout(() => { if (process.env.DIRETTA) { this.readyState = 1; collegati.add(this); this.onopen?.({}) } else this.close() }) }
  send(m) {
    const [join, ref, topic, evento, corpo] = JSON.parse(m)
    const ascolti = (corpo?.config?.postgres_changes ?? []).map((x, i) => ({ id: i + 1, ...x }))
    if (evento === 'phx_join' && ascolti.length) this.canali.set(topic, join)
    if (evento === 'phx_leave') this.canali.delete(topic)
    setTimeout(() => this.dice([join, ref, topic, 'phx_reply', { status: 'ok', response: evento === 'phx_join' ? { postgres_changes: ascolti } : {} }]))
  }
  dice(x) { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(x) }) }
  close() { if (this.readyState === 3) return; this.readyState = 3; collegati.delete(this); this.onclose?.({ code: 1000 }) }
}
if (process.env.DIRETTA) {
  let ultimo = 0
  const gira = async () => {
    const nuovi = await leggi(`cambi_finti?id=gt.${ultimo}&order=id`).catch(() => [])
    for (const c of Array.isArray(nuovi) ? nuovi : []) {
      ultimo = c.id
      const data = { type: c.tipo, schema: 'public', table: c.tabella, commit_timestamp: new Date().toISOString(), columns: Object.keys(c.riga).map((name) => ({ name, type: 'text' })), record: c.riga, old_record: {}, errors: null }
      for (const f of collegati) for (const [topic, join] of f.canali) { const m = [join, null, topic, 'postgres_changes', { ids: [1], data }]; if (!diretta.ritardo) f.dice(m); else if (diretta.ritardo < Infinity) setTimeout(() => f.dice(m), diretta.ritardo) }
    }
    setTimeout(gira, 80)
  }
  gira()
}

// ---------- uno schermo
export const errori = []
/** Risponde a qualunque cosa le si chieda: disegni e suoni qui non si vedono e non si sentono. */
export const muto = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : muto()), apply: () => muto(), construct: () => muto(), set: () => true })
/** @param extra pezzi del browser da mettere al posto di quelli muti, o la funzione che li dà: per esempio un AudioContext che prende nota. */
export function apri(nome, codice, n, extra = {}) {
  const console_ = new VirtualConsole()
  console_.on('jsdomError', (e) => { if (!/not implemented|Could not parse CSS/i.test(e.message)) errori.push(`${nome}: ${e.message}`) })
  const dom = new JSDOM('<!doctype html><html lang="it"><body><div id="root"></div></body></html>', { url: BASE + nome, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: console_ })
  const w = dom.window
  w.localStorage.setItem('anticapodano-2026-sessione', JSON.stringify({ access_token: gettone(chi(n)), refresh_token: 'finto', token_type: 'bearer', expires_in: 7200, expires_at: scade, user: { id: chi(n), aud: 'authenticated' } }))
  Object.assign(w, { AbortSignal, AbortController, Headers, Request, Response, TextEncoder, TextDecoder, structuredClone, WebSocket: Filo, AudioContext: muto(), Audio: muto(),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    fetch: async (dove, o = {}) => {
      const u = new URL(String(dove.url ?? dove))
      if (!u.pathname.startsWith('/rest/v1/')) throw new TypeError('rete')
      const h = Object.fromEntries(new Headers(o.headers))
      return fetch(`${API}/${u.pathname.slice(9)}${u.search}`, { method: o.method, headers: h, body: o.body, signal: o.signal })
    } })
  w.HTMLCanvasElement.prototype.getContext = () => null
  w.Element.prototype.scrollIntoView = () => undefined
  w.Element.prototype.animate ??= () => undefined
  w.document.fonts ??= { load: async () => [] }
  Object.assign(w, typeof extra === 'function' ? extra(w) : extra)
  w.addEventListener('error', (e) => errori.push(`${nome}: ${e.message}`))
  w.eval(codice)
  const p = {
    w, chiudi: () => w.close(),
    testo: () => w.document.body.textContent.replace(/\s+/g, ' '),
    tasti: (t) => [...w.document.querySelectorAll('button')].filter((b) => (t instanceof RegExp ? t.test(b.textContent) || t.test(b.getAttribute('aria-label') ?? '') : [b.textContent.trim(), b.getAttribute('aria-label')].includes(t))),
    async aspetta(cosa, ms = 12_000) {
      const vero = typeof cosa === 'function' ? cosa : () => (cosa instanceof RegExp ? cosa.test(p.testo()) : p.testo().includes(cosa))
      for (const fine = Date.now() + ms; Date.now() < fine; await pausa(50)) if (vero()) return true
      return false
    },
    async tocca(t, volte = 1) {
      if (!await p.aspetta(() => p.tasti(t).some((b) => !b.disabled))) throw new Error(`${nome}: manca il tasto ${t}`)
      const b = p.tasti(t).find((x) => !x.disabled)
      for (let i = 0; i < volte; i++) b.click()
    },
  }
  return p
}
