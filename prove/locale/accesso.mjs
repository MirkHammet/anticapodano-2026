// Entrare senza password: la vera funzione "accesso" (supabase/functions/accesso) con un finto servizio di accesso, e i telefoni veri davanti.
import { readFile, writeFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { apri, esito, fine, foto, gettone, leggi, rpc, scheda, tasto } from './attrezzi.mjs'

const INVITO = 'invito-finto', REGIA = 'regia-finta'
const API = `http://localhost:${process.env.PORTA_API ?? 3111}`
// ---------- il finto servizio: utenti con la loro password, gettoni usa e getta
// P4 e P5 fanno i nuovi: il finto database li conosce già, il finto accesso no.
const liberi = ['00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000004']
const utenti = new Map((await leggi('profili?select=id,slug')).map((p) => [p.id, { email: `${p.slug}@ospiti.anticapodano.app`, password: 'vecchia-password' }]).filter(([id]) => !liberi.includes(id)))
const gettoni = new Map(), ingressi = new Map()
const profili = (await leggi('profili?select=id,nome,slug,ruolo')).filter((p) => !liberi.includes(p.id))
globalThis.creaFinto = () => ({
  from: (tab) => ({
    select: () => ({
      in: async () => ({ data: [{ chiave: 'codice_invito', valore: INVITO }, { chiave: 'codice_regia', valore: REGIA }] }),
      eq: (_c, slug) => ({ maybeSingle: async () => ({ data: profili.find((p) => p.slug === slug) ?? null }) }),
    }),
    insert: async (riga) => { if (tab === 'profili') profili.push(riga); return { error: null } },
  }),
  rpc: async (_f, { codice }) => { const chi = ingressi.get(codice) ?? null; ingressi.delete(codice); return { data: chi } },
  auth: { admin: {
    createUser: async ({ email, password }) => { const id = liberi.shift(); utenti.set(id, { email, password }); return { data: { user: { id } }, error: null } },
    getUserById: async (id) => ({ data: { user: utenti.get(id) ?? null } }),
    generateLink: async ({ email }) => { const g = crypto.randomUUID(); gettoni.set(g, [...utenti].find(([, u]) => u.email === email)[0]); return { data: { properties: { hashed_token: g } } } },
    deleteUser: async () => ({}),
  } },
})
let funzione
globalThis.Deno = { env: { get: (k) => (k === 'SUPABASE_SECRET_KEYS' ? undefined : 'http://finto') }, serve: (f) => { funzione = f } }
const sorgente = stripTypeScriptTypes(await readFile('supabase/functions/accesso/index.ts', 'utf8')).replace(/import \{ createClient \}[^\n]*/, 'const createClient = globalThis.creaFinto')
const copia = `${tmpdir()}/accesso-${process.pid}.mjs`
await writeFile(copia, sorgente)
await import(pathToFileURL(copia).href)
const chiama = async (corpo) => { const r = await funzione(new Request('http://finto', { method: 'POST', body: JSON.stringify(corpo) })); return [r.status, await r.json()] }

// ---------- la funzione da sola
const chiave = 'a'.repeat(64)
esito('senza invito non si entra', (await chiama({ nome: 'Nuovo', chiave, invito: 'boh' }))[0] === 403)
esito('un nome preso non si prende col solo invito', (await chiama({ nome: 'P1', chiave, invito: INVITO }))[0] === 409)
esito('nemmeno scritto in un altro modo', (await chiama({ nome: ' p1! ', chiave, invito: INVITO }))[0] === 409)
esito('il link della regia non apre il profilo di un ospite', (await chiama({ nome: 'P1', chiave, invito: REGIA }))[0] === 409)
esito('la regia rientra col suo link', !!(await chiama({ nome: 'P0', chiave, invito: REGIA }))[1].gettone)
esito('la regia col link degli ospiti no', (await chiama({ nome: 'P0', chiave, invito: INVITO }))[0] === 409)
esito('un link inventato non vale', (await chiama({ ingresso: 'b'.repeat(64) }))[0] === 403 && (await chiama({ ingresso: '' }))[0] === 403)

// ---------- i telefoni
let cade = false
const strade = async (ctx) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }
  const sessione = (id) => ({ access_token: gettone(id), refresh_token: 'finto', token_type: 'bearer', expires_in: 7200, user: { id, aud: 'authenticated' } })
  await ctx.route(/supabase\.co\/functions\/v1\/accesso/, async (r) => {
    const x = await funzione(new Request('http://finto', { method: r.request().method(), body: r.request().postData() ?? undefined }))
    if (cade) return r.abort()
    return r.fulfill({ status: x.status, headers: cors, body: await x.text() })
  })
  await ctx.route(/supabase\.co\/auth\/v1\//, async (r) => {
    const u = r.request().url(), c = JSON.parse(r.request().postData() ?? '{}')
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors })
    const id = /verify/.test(u) ? gettoni.get(c.token_hash) : [...utenti].find(([, x]) => x.email === c.email && x.password === c.password)?.[0]
    gettoni.delete(c.token_hash)
    return id ? r.fulfill({ status: 200, headers: cors, body: JSON.stringify(sessione(id)) }) : r.fulfill({ status: 400, headers: cors, body: JSON.stringify({ code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }) })
  })
  // Il nome delle persone nuove sta solo qui.
  await ctx.route(/rest\/v1\/profili\?select=id%2Cnome%2Cslug%2Cruolo&id=eq\./, (r) => { const p = profili.find((x) => r.request().url().includes(x.id)); return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(p ? [p] : []) }) })
}
const nuovo = (indirizzo, n) => apri(indirizzo, n, { width: 360, height: 560 }, { sconosciuto: true, strade })
const intero = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1)
const entra = async (p, nome) => { await p.getByLabel('Come ti chiami?').fill(nome); await tasto(p, 'Entra').click() }

const a = await nuovo(`?invito=${INVITO}`, 5)
await a.getByLabel('Come ti chiami?').waitFor({ timeout: 15000 }); await foto(a, 'accesso')
esito('l\'accesso non chiede password e sta nello schermo', !(await a.getByLabel(/password/i).count()) && await intero(a))
cade = true; await entra(a, 'Zoe'); await a.getByRole('alert').waitFor({ timeout: 8000 }); cade = false
await tasto(a, 'Entra').click(); await a.getByText('Desktop di Zoe').waitFor({ timeout: 15000 })
esito('rete caduta a metà iscrizione: chi riprova rientra', profili.filter((p) => p.slug === 'zoe').length === 1)
await a.reload(); await a.getByText('Desktop di Zoe').waitFor({ timeout: 15000 })
esito('il telefono si ricorda di chi è', true)

const b = await nuovo(`?invito=${INVITO}`, 6)
await entra(b, 'Zoe'); await b.getByText('Questo nome è già preso').waitFor({ timeout: 8000 }); await foto(b, 'accesso-preso')
esito('un altro telefono non prende quel nome', !(await b.getByText('Desktop di').count()) && await intero(b))

// La regia fa il link vero: il codice passa anche dal database.
await rpc('gacha_regia', { azione: 'dai', valori: { chi: ['00000000-0000-0000-0000-000000000002'], richiesta: 'accesso' } })
await fetch(`${API}/punti`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${gettone('00000000-0000-0000-0000-000000000000')}` }, body: JSON.stringify([{ profilo_id: '00000000-0000-0000-0000-000000000002', punti: 7, gioco: 'regia', motivo: 'Prova', assegnato_da: '00000000-0000-0000-0000-000000000000' }]) })
const regia = await apri('regia.html', 0, { width: 988, height: 582 })
let codice = ''
regia.on('response', async (r) => { if (r.url().includes('rpc/ingresso_crea')) codice = await r.json() })
await scheda(regia, 'Facce'); await regia.getByLabel('Chi deve rientrare').selectOption({ label: 'P2' })
await regia.getByRole('img', { name: 'Codice per P2' }).waitFor({ timeout: 8000 }); await foto(regia, 'regia-rientro')
esito('regia: il codice per rientrare sta nello schermo', await regia.locator('.regia-finestra .w98-corpo').evaluate((e) => e.scrollHeight <= e.clientHeight + 1))
esito('il link è lungo e a caso', /^[0-9a-f]{64}$/.test(codice))
ingressi.set(codice, '00000000-0000-0000-0000-000000000002')
const c = await nuovo(`?ingresso=${codice}`, 7)
await c.getByText('Desktop di P2').waitFor({ timeout: 15000 })
await c.waitForTimeout(2500); await foto(c, 'accesso-rientro')
esito('col link si ritrova il profilo, coi punti e i gacha di prima', await c.locator('.casa-conto').getByText('7', { exact: true }).count() === 1 && await c.getByText('Hai un gacha da aprire').count() === 1)
esito('il codice sparisce dall\'indirizzo', !c.url().includes('ingresso'))
const d = await nuovo(`?ingresso=${codice}`, 8)
await d.getByText('scaduto o già usato').waitFor({ timeout: 15000 }); await foto(d, 'accesso-usato')
esito('lo stesso link non vale due volte', !(await d.getByText('Desktop di').count()))
// Incollato a mano, come serve nell'app installata su iPhone.
ingressi.set('c'.repeat(64), '00000000-0000-0000-0000-000000000003')
await d.getByLabel('Il tuo link per rientrare').fill(`http://localhost/?ingresso=${'c'.repeat(64)}`); await tasto(d, 'Rientra col link').click()
await d.getByText('Desktop di P3').waitFor({ timeout: 15000 })
esito('il link si può anche incollare', true)
await fine()
