// Attrezzi comuni alle prove degli schermi: apre TV, regia e telefoni contro il finto Supabase di avvia.sh.
// DIRETTA=si imita anche Realtime (i cambi li annota finta-diretta.sql); senza, restano solo le letture periodiche e il gioco deve reggere lo stesso.
import { createHmac } from 'node:crypto'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const BASE = 'http://localhost:4173/anticapodano-2026/'
const API = `http://localhost:${process.env.PORTA_API ?? 3111}`
export const FOTO = process.env.FOTO
let falliti = 0
const avvio = Date.now()
export const esito = (nome, ok, extra = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', nome, extra, `[${Math.round((Date.now() - avvio) / 1000)} s]`) }
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url')
const scade = Math.floor(Date.now() / 1000) + 7200
export const gettone = (id) => {
  const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', exp: scade })}`
  return `${corpo}.${createHmac('sha256', process.env.SEGRETO).update(corpo).digest('base64url')}`
}
const errori = []
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
export const senzaRete = new Set()

/** Ogni richiesta al database: quando, da quale schermo, cosa. */
const richieste = []
const collegati = new Map()
/** Il protocollo di Realtime, quanto basta a un canale che ascolta tutto lo schema. */
function collega(ws, id) {
  const canali = new Map()
  collegati.set(ws, { id, canali })
  ws.onClose(() => collegati.delete(ws))
  ws.onMessage((m) => {
    const [join, ref, topic, evento, corpo] = JSON.parse(m)
    const ascolti = (corpo?.config?.postgres_changes ?? []).map((x, i) => ({ id: i + 1, ...x }))
    if (evento === 'phx_join' && ascolti.length) canali.set(topic, join)
    if (evento === 'phx_leave') canali.delete(topic)
    ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response: evento === 'phx_join' ? { postgres_changes: ascolti } : {} }]))
  })
}
if (process.env.DIRETTA) {
  let ultimo = 0
  const gira = async () => {
    const nuovi = await leggi(`cambi_finti?id=gt.${ultimo}&order=id`).catch(() => [])
    for (const c of Array.isArray(nuovi) ? nuovi : []) {
      ultimo = c.id
      const data = { type: c.tipo, schema: 'public', table: c.tabella, commit_timestamp: new Date().toISOString(), columns: Object.keys(c.riga).map((name) => ({ name, type: 'text' })), record: c.riga, old_record: {}, errors: null }
      for (const [ws, { id, canali }] of collegati) {
        // Come nel database vero, le missioni segrete degli altri non si annunciano.
        if (c.tabella === 'missioni' && !c.riga.svelata_il && ![c.riga.profilo_id, c.riga.testimone_id].includes(id)) continue
        for (const [topic, join] of canali) ws.send(JSON.stringify([join, null, topic, 'postgres_changes', { ids: [1], data }]))
      }
    }
    setTimeout(gira, 80)
  }
  setTimeout(gira)
}

/** Con `sconosciuto` la pagina si apre senza sapere chi è: schermo d'accesso. `strade` mette altre risposte finte prima di aprirla. */
export async function apri(pagina, n, viewport, { sconosciuto = false, strade = async () => undefined } = {}) {
  const id = `00000000-0000-0000-0000-00000000000${n}`
  const ctx = await browser.newContext({ viewport })
  if (!sconosciuto) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), ['anticapodano-2026-sessione', JSON.stringify({
    access_token: gettone(id), refresh_token: 'finto', token_type: 'bearer', expires_in: 7200, expires_at: scade, user: { id, aud: 'authenticated' },
  })])
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errori.push(`${pagina}${n}: ${e.message}`))
  await ctx.routeWebSocket(/supabase\.co/, (ws) => (process.env.DIRETTA && !senzaRete.has(n) ? collega(ws, id) : ws.close()))
  await ctx.route(/supabase\.co/, async (r) => {
    const q = r.request()
    if (senzaRete.has(n)) return r.abort()
    const u = new URL(q.url())
    if (q.method() !== 'OPTIONS') richieste.push([Date.now(), pagina + n, u.pathname.slice(9)])
    if (!u.pathname.startsWith('/rest/v1/')) return r.abort()
    try {
      const h = { ...q.headers() }
      delete h.host; delete h.origin; delete h['content-length']
      const x = await fetch(`${API}/${u.pathname.slice(9)}${u.search}`, { method: q.method(), headers: h, body: q.postData() ?? undefined })
      await r.fulfill({ status: x.status, headers: { 'content-type': x.headers.get('content-type') ?? 'application/json', 'access-control-allow-origin': '*' }, body: Buffer.from(await x.arrayBuffer()) })
    } catch { await r.abort().catch(() => undefined) }
  })
  await strade(ctx)
  await p.goto(BASE + pagina)
  return p
}
export const foto = (p, n) => FOTO && p.screenshot({ path: `${FOTO}/${n}.png` })
export const tasto = (p, name) => p.getByRole('button', { name })
/** Dal telefono: apre Start e tocca una voce. */
export const daStart = async (p, voce) => { await tasto(p, 'Start').click(); await p.getByRole('menuitem', { name: voce }).click() }
/** Chiama una funzione del server come regia. */
export const rpc = async (funzione, corpo, chi = 0) => {
  const r = await fetch(`${API}/rpc/${funzione}`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${gettone(`00000000-0000-0000-0000-00000000000${chi}`)}` }, body: JSON.stringify(corpo),
  })
  if (!r.ok) throw new Error(await r.text())
}
/** Cambia una riga come regia. */
export const cambia = (percorso, corpo) => fetch(`${API}/${percorso}`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${gettone('00000000-0000-0000-0000-000000000000')}` }, body: JSON.stringify(corpo) })
export const leggi = async (percorso) => (await fetch(`${API}/${percorso}`, { headers: { authorization: `Bearer ${gettone('00000000-0000-0000-0000-000000000000')}` } })).json()
export const scheda = (regia, nome) => regia.locator('.regia-schede, .regia-barra').getByRole('button', { name: nome }).first().click()
/** Manda un modulo in onda dal menu in basso, da qualunque scheda. */
export const manda = async (regia, modulo) => { await tasto(regia, /^In onda/).click(); await regia.getByRole('menuitem', { name: modulo }).click() }
export async function fine() {
  esito('nessun errore in pagina', errori.length === 0, errori.join(' | '))
  const minuti = (Date.now() - avvio) / 60_000
  const conta = (i) => Object.entries(richieste.reduce((s, r) => ({ ...s, [r[i]]: (s[r[i]] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${Math.round(v / minuti)}`).join(', ')
  const ultimi = richieste.filter((r) => r[0] > Date.now() - 20_000).length * 3
  console.log(`richieste al minuto: negli ultimi 20 s ${ultimi}, in media ${Math.round(richieste.length / minuti)} (${conta(1)}) (${conta(2)})`)
  await browser.close()
  process.exit(falliti ? 1 : 0)
}
