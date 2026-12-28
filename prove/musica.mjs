// Prova del sottofondo con uno Spotify finto: nessuna musica vera, database vero.
// Uso: npm run build && npm run preview, poi REGIA=... node prove/musica.mjs
// Crea un profilo che inizia per "prova-", da cancellare (vedi CLAUDE.md). Alla fine rimette musica e serata com'erano.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const BASE = process.env.BASE ?? 'http://localhost:4173/anticapodano-2026/'
const { REGIA, FOTO } = process.env
const nome = `Prova musica ${Date.now().toString(36)}`
const PASSWORD = crypto.randomUUID()
let falliti = 0
const esito = (n, ok, x = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', n, x) }

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined
const browser = await chromium.launch({ proxy })
const ctx = await browser.newContext({ viewport: { width: 1180, height: 1000 }, ignoreHTTPSErrors: !!proxy })

// Spotify finto
const s = { suona: false, playlist: null, volume: 100, salti: 0, rinnovi: 0, scambi: 0, computer: false, comandi: [] }
const json = (r, corpo, status = 200) => r.fulfill({ status, json: corpo, headers: { 'access-control-allow-origin': '*' } })
await ctx.route('https://accounts.spotify.com/authorize*', (r) => {
  const p = new URL(r.request().url()).searchParams
  return r.fulfill({ status: 302, headers: { location: `${p.get('redirect_uri')}?code=finto&state=${p.get('state')}` } })
})
await ctx.route('https://accounts.spotify.com/api/token', (r) => {
  const p = new URLSearchParams(r.request().postData())
  if (p.get('grant_type') === 'authorization_code') s.scambi++
  else s.rinnovi++
  // Il primo gettone dura poco: obbliga a provare anche il rinnovo.
  return json(r, { access_token: 'a', refresh_token: 'b', expires_in: s.rinnovi ? 3600 : 65 })
})
await ctx.route('https://api.spotify.com/**', (r) => {
  const q = r.request()
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
  const u = new URL(q.url())
  const via = u.pathname.replace('/v1/me/player', '')
  if (q.method() !== 'GET') s.comandi.push(`${via} ${u.search} ${q.postData() ?? ''}`)
  if (via === '/devices') return json(r, { devices: [{ id: 'tel', type: 'Smartphone' }, ...(s.computer ? [{ id: 'mac', type: 'Computer' }] : [])] })
  if (via === '/play') { s.suona = true; s.playlist = JSON.parse(q.postData() ?? '{}').context_uri ?? s.playlist }
  if (via === '/pause') s.suona = false
  if (via === '/next') s.salti++
  if (via === '/volume') s.volume = Number(u.searchParams.get('volume_percent'))
  if (via === '') return json(r, { is_playing: s.suona, item: { name: 'Brano finto', artists: [{ name: 'Nessuno' }], external_urls: { spotify: 'https://open.spotify.com/' } } })
  return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
})
const fino = async (n, f, ms = 15_000) => {
  const t = Date.now()
  while (!f() && Date.now() - t < ms) await new Promise((k) => setTimeout(k, 100))
  esito(n, f(), `${Date.now() - t} ms`)
}

const errori = []
const regia = await ctx.newPage()
regia.on('pageerror', (e) => errori.push(e.message))
await regia.goto(`${BASE}regia.html?invito=${REGIA}`)
await regia.getByLabel('Il tuo nome').fill(nome)
await regia.getByLabel('Password').fill(PASSWORD)
await regia.getByRole('button', { name: 'Entra' }).click()
const scheda = (nome) => regia.getByLabel('Schede della regia').getByRole('button', { name: nome }).click()
const manda = async (modulo) => { await regia.getByRole('button', { name: /^In onda/ }).click(); await regia.getByRole('menuitem', { name: modulo }).click() }
const musica = regia.locator('.scheda-musica')
await scheda('Musica')
await musica.waitFor()
// Le playlist vere non si toccano: la prova parte solo se non ce ne sono.
if (!(await musica.getByText('Playlist degli anni: 0').count())) { console.log('Ci sono già playlist salvate: prova non eseguita'); process.exit(1) }

const tv = await ctx.newPage()
tv.on('pageerror', (e) => errori.push(e.message))
await tv.goto(`${BASE}tv.html`)
await tv.getByRole('button', { name: 'Collega Spotify' }).click()
await tv.getByText('Spotify collegato').waitFor()
esito('collegamento riuscito, codice usato una volta', s.scambi === 1 && !tv.url().includes('code='))

const salva = async (anno, id) => {
  await musica.getByRole('button', { name: anno ? String(anno) : 'Generale', exact: true }).click()
  await musica.getByLabel('Link della playlist').fill(`https://open.spotify.com/intl-it/playlist/${id}?si=x`)
  await musica.getByRole('button', { name: 'Salva' }).click()
  await musica.getByText('Salvata', { exact: true }).waitFor()
}
await musica.getByLabel('Link della playlist').fill('ciao')
await musica.getByRole('button', { name: 'Salva' }).click()
esito('link sbagliato rifiutato', await musica.getByText('Incolla il link').isVisible())
await salva(0, 'provaGenerale00')
await salva(1994, 'provaNovanta400')

await tv.getByRole('button', { name: 'Accendi la TV' }).click()
await musica.getByText("Apri l'app di Spotify sul Mac").waitFor({ timeout: 20_000 })
esito('senza Spotify aperto sul Mac la regia lo dice', !s.suona)
s.computer = true
await fino('parte la playlist generale sul Mac', () => s.suona && s.playlist === 'spotify:playlist:provaGenerale00')
esito('mai sul telefono', !s.comandi.some((c) => c.includes('device_id=tel')))
await scheda('Serata'); await regia.getByRole('button', { name: '1994', exact: true }).click(); await scheda('Musica')
await fino("cambia con l'anno", () => s.playlist === 'spotify:playlist:provaNovanta400')
await musica.getByText('Brano finto').waitFor()
if (FOTO) await musica.screenshot({ path: `${FOTO}/musica.png` })
await manda('Classifica')
await new Promise((k) => setTimeout(k, 3000))
esito('un altro modulo col sottofondo non fa ripartire la playlist', s.comandi.filter((c) => c.includes('provaNovanta400')).length === 1)
await musica.getByRole('button', { name: 'Salta brano' }).click()
await fino('salta una volta sola', () => s.salti === 1)
await musica.getByLabel('Abbassa il volume').click()
await fino('volume', () => s.volume === 40)
await musica.getByRole('button', { name: 'Silenzio' }).click()
await fino('silenzio', () => !s.suona)
await musica.getByRole('button', { name: 'Musica', exact: true }).click()
await fino('riprende da dove era', () => s.suona && !s.comandi.filter((c) => c.startsWith('/play')).at(-1).includes('context_uri'))
s.suona = false
await new Promise((k) => setTimeout(k, 9000))
esito("la pausa fatta dall'app di Spotify resta", !s.suona)
s.suona = true
await scheda('Annunci'); await regia.getByRole('button', { name: /Prova: mezzanotte/ }).click()
await fino("tace nell'ultimo minuto", () => !s.suona, 20_000)
await regia.getByRole('button', { name: 'Rimetti la mezzanotte vera' }).click(); await scheda('Musica')
await fino('torna dopo il finale', () => s.suona)
esito('permesso rinnovato', s.rinnovi >= 1, `${s.rinnovi}`)

// Si rimette tutto com'era
await musica.getByLabel('Alza il volume').click()
await scheda('Serata'); await regia.getByRole('button', { name: '1994', exact: true }).click(); await scheda('Musica')
await manda('Conto alla rovescia')
await tv.close()
const tolte = await regia.evaluate(async () => {
  const { access_token } = JSON.parse(localStorage.getItem('anticapodano-2026-sessione'))
  const r = await fetch('https://zusyxuhszfxjoxpdjpdp.supabase.co/rest/v1/musica_playlist?anno=in.(0,1994)', {
    method: 'DELETE', headers: { apikey: 'sb_publishable_gDqALbaOfWy3MHV9UUB1CA_L3QizZKc', Authorization: `Bearer ${access_token}` },
  })
  return r.ok
})
esito('playlist di prova tolte', tolte)
esito('nessun errore in pagina', errori.length === 0, errori.join(' | '))
await browser.close()
process.exit(falliti ? 1 : 0)
