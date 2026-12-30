// Orologio di prova ed eventi del cambio anno sulle pagine vere: TV, regia e due telefoni insieme, col database finto.
// Niente browser: le pagine girano in jsdom. Si vedono testi, tasti e tempi, non la grafica (quella la guarda regia.mjs). Circa un minuto e mezzo;
// con PARTE=ora, PARTE=catena o PARTE=mezzanotte solo quel pezzo.
// DIRETTA=si imita anche Realtime, come in attrezzi.mjs.
import { createHmac } from 'node:crypto'
import { JSDOM, VirtualConsole } from 'jsdom'
import { build } from 'vite'

const API = `http://localhost:${process.env.PORTA_API ?? 3111}`
const BASE = 'http://localhost:4173/anticapodano-2026/'
let falliti = 0
const avvio = Date.now()
const esito = (nome, ok, extra = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', nome, extra, `[${Math.round((Date.now() - avvio) / 1000)} s]`) }
const pausa = (ms) => new Promise((r) => setTimeout(r, ms))
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const scade = Math.floor(Date.now() / 1000) + 7200
const chi = (n) => `00000000-0000-0000-0000-00000000000${n}`
const gettone = (id) => {
  const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', exp: scade })}`
  return `${corpo}.${createHmac('sha256', process.env.SEGRETO ?? 'x').update(corpo).digest('base64url')}`
}
const testa = (n = 0) => ({ 'content-type': 'application/json', authorization: `Bearer ${gettone(chi(n))}` })
const leggi = async (percorso) => (await fetch(`${API}/${percorso}`, { headers: testa() })).json()
/** Falso se il server ha detto di no. */
const rpc = async (funzione, corpo, n) => (await fetch(`${API}/rpc/${funzione}`, { method: 'POST', headers: testa(n), body: JSON.stringify(corpo) })).ok

const pacchetto = async (pagina) => {
  const r = await build({ logLevel: 'silent', define: { 'process.env.NODE_ENV': '"production"' }, build: { write: false, minify: false, cssCodeSplit: false, modulePreload: false,
    rollupOptions: { input: `src/${pagina}/main.tsx`, output: { format: 'iife', codeSplitting: false } } } })
  return [r].flat()[0].output.find((x) => x.type === 'chunk').code
}
const [ospiti, regiaJs, tvJs] = await Promise.all(['ospiti', 'regia', 'tv'].map(pacchetto))

// ---------- Realtime finto: quanto basta a un canale che ascolta tutto lo schema
const collegati = new Set()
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
      for (const f of collegati) for (const [topic, join] of f.canali) f.dice([join, null, topic, 'postgres_changes', { ids: [1], data }])
    }
    setTimeout(gira, 80)
  }
  gira()
}

// ---------- uno schermo
const errori = []
/** Risponde a qualunque cosa le si chieda: disegni e suoni qui non si vedono e non si sentono. */
const muto = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : muto()), apply: () => muto(), construct: () => muto(), set: () => true })
function apri(nome, codice, n) {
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
const apriTv = async () => { const p = apri('tv.html', tvJs, 0); await p.tocca('Accendi la TV'); return p }
/** L'ora scritta sullo schermo è questa, con un secondo o due di gioco. */
const segna = (p, attesa) => {
  const s = (x) => x.split(':').reduce((a, b) => a * 60 + +b, 0)
  return (p.testo().match(/(?<!\d)\d\d:\d\d:\d\d/g) ?? []).some((x) => Math.abs(s(x) - s(attesa)) <= 2)
}
const oraFinta = async () => new Date(Date.now() + (await leggi('serata'))[0].ora_scarto_ms).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome' })
const catena = async () => { const [[s], [c], [a]] = await Promise.all([leggi('serata'), leggi('scaletta'), leggi('anni_stato')]); return { modulo: s.modulo, passo: c.passo, attiva: c.attiva, pagina: a.pagina, anno: a.anno } }

const regia = apri('regia.html', regiaJs, 0)
let tv = await apriTv()
const tel = [1, 2].map((n) => apri('', ospiti, n))
const tutti = () => [regia, tv, ...tel]
const fa = (parte) => !process.env.PARTE || process.env.PARTE === parte
const FINALE = /ULTIMO MINUTO|Millennium Bug|Fine del millennio/, AUGURI = /BUON ANNO/

// ---------- fuori dal test
await regia.aspetta('Manda in onda')
esito('fuori dal test l\'ora in regia non si tocca', regia.tasti('Orologio di prova').length === 0 && !await rpc('orologio_regia', { azione: 'salta', valori: { secondi: -10 } }))

// ---------- si imposta, scorre, la vedono tutti
await rpc('prova_regia', { azione: 'accendi' })
let c
esito('test acceso ovunque', (await Promise.all(tutti().map((p) => p.aspetta('MODALITÀ TEST')))).every(Boolean))
await regia.tocca('Orologio di prova'); await regia.aspetta('Ora vera')
if (fa('ora')) {
  const campo = regia.w.document.querySelector('input[type="datetime-local"]')
  Object.getOwnPropertyDescriptor(regia.w.HTMLInputElement.prototype, 'value').set.call(campo, '2026-12-31T22:59:50')
  campo.dispatchEvent(new regia.w.Event('input', { bubbles: true }))
  await regia.tocca('Imposta')
  await regia.aspetta('Ora simulata')
  const lontana = (p) => p.w.document.querySelector('.casa-riga [aria-label="Alla mezzanotte"], .casa-riga')?.textContent ?? ''
  await tv.aspetta(() => /22:59:5|23:00:/.test(tv.testo()))
  esito('la TV segna l\'ora simulata', segna(tv, await oraFinta()))
  esito('anche la regia', segna(regia, await oraFinta()))
  esito('e i telefoni contano dalla stessa ora', (await Promise.all(tel.map((p) => p.aspetta(() => !/giorn/.test(lontana(p)) && p.w.document.querySelector('.casa-riga'))))).every(Boolean))
  esito('il promemoria di un\'ora parte da solo', await tv.aspetta('Manca un\'ora alla mezzanotte', 14_000))
  const prima = await oraFinta(); await pausa(4_000)
  esito('e l\'ora scorre', !segna(tv, prima) && segna(tv, await oraFinta()))
  tv.chiudi(); tv = await apriTv(); await tv.aspetta(/23:00:/)
  esito('TV ricaricata: stessa ora simulata', segna(tv, await oraFinta()))

  // ---------- salto indietro: ricompare
  await regia.tocca(/^Promemoria 1 h\d/)
  esito('salto indietro: il promemoria se ne va', await tv.aspetta(() => /22:59:5/.test(tv.testo()) && !/Manca un'ora/.test(tv.testo())))
  esito('e poi torna al suo momento', await tv.aspetta('Manca un\'ora alla mezzanotte', 14_000))
}

// ---------- catena: doppi tocchi, ricarica a metà, salto indietro
await rpc('anni_regia', { azione: 'durata', valori: { secondi: 5 } }); await rpc('squizz_regia', { azione: 'tempi', valori: { quante: 2, tempo_s: 5, pausa_s: 5 } })
await fetch(`${API}/serata?id=eq.1`, { method: 'PATCH', headers: testa(), body: JSON.stringify({ anno: 1991 }) })
if (fa('catena')) {
  await regia.tocca('Serata')
  await regia.tocca('Via al 1991', 2)
  await tv.aspetta('Apertura finta')
  c = await catena()
  esito('due tocchi su Via: una partenza sola', c.modulo === 'anni' && c.passo === 1 && c.pagina === 0 && c.anno === 1991, JSON.stringify(c))
  await tv.aspetta('1/3', 14_000); tv.chiudi(); const { pagina } = await catena(); tv = await apriTv(); await tv.aspetta(/[123]\/3/)
  c = await catena()
  esito('TV ricaricata a metà: si riparte dalla stessa pagina', c.modulo === 'anni' && c.pagina >= pagina && c.pagina <= pagina + 1, `${pagina}, poi ${c.pagina}`)
  await regia.tocca('Orologio di prova'); await regia.tocca(/^Promemoria 2 h/); await tv.aspetta(/[123]\/3/)
  const dopo = await catena()
  esito('salto indietro a metà: la catena non si muove', dopo.modulo === 'anni' && dopo.attiva && dopo.pagina <= c.pagina + 1, `${c.pagina}, poi ${dopo.pagina}`)
  await regia.tocca('Serata'); await regia.tocca(/^Avanti: Squizz/, 2); await tv.aspetta('Domanda di prova', 14_000)
  c = await catena(); esito('due tocchi su Avanti: un passo solo', c.modulo === 'squizz' && c.passo === 2, JSON.stringify(c))
}

// ---------- ultimo minuto, con lo Squizz in corso
if (fa('mezzanotte')) {
  if (!fa('catena')) { await rpc('scaletta_regia', { azione: 'via', valori: { anno: 1991 } }); await rpc('scaletta_regia', { azione: 'avanti' }); await tv.aspetta('Domanda di prova', 14_000) }
  await regia.tocca('Orologio di prova'); await regia.tocca(/^Ultimo minuto/)
  esito('l\'ultimo minuto prende TV e telefoni', (await Promise.all([tv, ...tel].map((p) => p.aspetta(FINALE, 20_000)))).every(Boolean))
  const domande = (await leggi('squizz_round?select=id')).length
  tv.chiudi(); tel[1].chiudi(); [tv, tel[1]] = [await apriTv(), apri('', ospiti, 2)]
  esito('ricaricati a metà: ancora l\'ultimo minuto', (await Promise.all([tv, tel[1]].map((p) => p.aspetta(FINALE)))).every(Boolean))
  await regia.tocca(/^Mezzanotte/); await tv.aspetta('TUTTI IN PIEDI!')
  esito('dieci secondi prima nessuno ha ancora fatto gli auguri', ![tv, ...tel].some((p) => AUGURI.test(p.testo())))
  esito('mezzanotte: auguri su tutti gli schermi', (await Promise.all([tv, ...tel].map((p) => p.aspetta(AUGURI, 16_000)))).every(Boolean))
  c = await catena(); esito('intanto la catena e lo Squizz aspettano', c.modulo === 'squizz' && c.passo === 2 && (await leggi('squizz_round?select=id')).length === domande)
  await regia.tocca(/^Promemoria 10 min/)
  esito('salto indietro da dopo mezzanotte: torna il gioco', (await Promise.all([tv, ...tel].map((p) => p.aspetta(() => !AUGURI.test(p.testo()) && !FINALE.test(p.testo()))))).every(Boolean) && (await catena()).modulo === 'squizz')
  await regia.tocca(/^Mezzanotte/); esito('e la mezzanotte si può rifare', await tv.aspetta(AUGURI, 20_000))
  await regia.tocca(/^Fine del brindisi/); await tv.aspetta(AUGURI)
  esito('finito il brindisi gli schermi tornano al gioco', (await Promise.all([tv, ...tel].map((p) => p.aspetta(() => !AUGURI.test(p.testo()), 18_000)))).every(Boolean) && (await catena()).modulo === 'squizz')
  await regia.tocca(/^Avviso cerimonia/)
  esito('cinque minuti dopo la regia ricorda la cerimonia', await regia.aspetta('Vai alla cerimonia', 18_000))
}

// ---------- si torna all'ora vera
await regia.tocca('Orologio di prova'); await regia.tocca(/^Promemoria 5 min/); await regia.aspetta('Ora simulata')
await regia.tocca('Torna all\'ora vera'); await regia.aspetta(() => /Ora vera/.test(regia.testo()) && !/simulata/.test(regia.testo()))
esito('ora vera di nuovo', (await leggi('serata'))[0].ora_scarto_ms === 0)
await regia.tocca(/^Ultimi 10 secondi/); await tv.aspetta(FINALE)
await rpc('prova_regia', { azione: 'spegni' })
esito('spento il test ogni schermo torna alla festa, all\'ora vera', (await Promise.all(tutti().map((p) => p.aspetta(() => !/MODALITÀ TEST/.test(p.testo()) && !FINALE.test(p.testo()))))).every(Boolean)
  && (await leggi('serata'))[0].ora_scarto_ms === 0 && segna(tv, new Date().toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome' })))
esito('e l\'orologio di prova non c\'è più', await regia.aspetta(() => regia.tasti('Orologio di prova').length === 0 && /modalità test/i.test(regia.testo())))
esito('nessun errore in pagina', errori.length === 0, [...new Set(errori)].slice(0, 4).join(' | '))
process.exit(falliti ? 1 : 0)
