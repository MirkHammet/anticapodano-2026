// TV, regia e quattro telefoni contro il finto Supabase di avvia.sh. Senza diretta (Realtime): se passa qui,
// il gioco regge anche quando il collegamento in diretta cade e restano solo le letture periodiche.
import { createHmac } from 'node:crypto'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const BASE = 'http://localhost:4173/anticapodano-2026/'
const FOTO = process.env.FOTO
let falliti = 0
const avvio = Date.now()
const esito = (nome, ok, extra = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', nome, extra, `[${Math.round((Date.now() - avvio) / 1000)} s]`) }
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url')
const scade = Math.floor(Date.now() / 1000) + 7200
const gettone = (id) => {
  const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', exp: scade })}`
  return `${corpo}.${createHmac('sha256', process.env.SEGRETO).update(corpo).digest('base64url')}`
}
const errori = []
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
const senzaRete = new Set()

async function apri(pagina, n, viewport) {
  const id = `00000000-0000-0000-0000-00000000000${n}`
  const ctx = await browser.newContext({ viewport })
  await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), ['anticapodano-2026-sessione', JSON.stringify({
    access_token: gettone(id), refresh_token: 'finto', token_type: 'bearer', expires_in: 7200, expires_at: scade, user: { id, aud: 'authenticated' },
  })])
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errori.push(`${pagina}${n}: ${e.message}`))
  await ctx.routeWebSocket(/supabase\.co/, (ws) => ws.close())
  await ctx.route(/supabase\.co/, async (r) => {
    const q = r.request()
    if (senzaRete.has(n)) return r.abort()
    const u = new URL(q.url())
    if (!u.pathname.startsWith('/rest/v1/')) return r.abort()
    try {
      const h = { ...q.headers() }
      delete h.host; delete h.origin; delete h['content-length']
      const x = await fetch(`http://localhost:3111/${u.pathname.slice(9)}${u.search}`, { method: q.method(), headers: h, body: q.postData() ?? undefined })
      await r.fulfill({ status: x.status, headers: { 'content-type': x.headers.get('content-type') ?? 'application/json', 'access-control-allow-origin': '*' }, body: Buffer.from(await x.arrayBuffer()) })
    } catch { await r.abort().catch(() => undefined) }
  })
  await p.goto(BASE + pagina)
  return p
}
const foto = (p, n) => FOTO && p.screenshot({ path: `${FOTO}/${n}.png` })
const tasto = (p, name) => p.getByRole('button', { name })

const regia = await apri('regia.html', 0, { width: 1180, height: 1000 })
const tv = await apri('tv.html', 0, { width: 1920, height: 1080 })
await foto(tv, 'tv-accensione')
await tasto(tv, 'Accendi la TV').click()
const tel = await Promise.all([1, 2, 3, 4].map((n) => apri('', n, { width: 375, height: 700 })))
await tasto(regia, 'Squizz').click()
await tasto(regia, '1994').click()
await tasto(regia, '10 s').first().click()
await regia.getByRole('button', { name: '5 s', exact: true }).click()
await tasto(regia, 'Avvia il 1994').click()

const domanda = async (n) => {
  await tv.locator('.sq-tv h2', { hasText: `DOMANDA ${n}` }).waitFor({ timeout: 25000 })
  await Promise.all(tel.map((p) => p.locator('.sq-telefono h2 span:last-child', { hasText: new RegExp(`^${n}$`) }).waitFor({ timeout: 25000 })))
}
await domanda(1)
esito('la prima domanda arriva a TV e telefoni', true)
const testoRegia = await regia.locator('body').innerText()
esito('la regia non mostra domanda né opzioni', !/finta|Quella/.test(testoRegia))

const giusta = tel[0].getByRole('button', { name: 'Quella giusta' })
const primo = giusta.click({ timeout: 15000 })
senzaRete.add(2)
await tel[1].getByRole('button', { name: 'Quella giusta' }).click({ timeout: 15000 })
await primo
await tel[2].getByRole('button', { name: 'Quella ignorante' }).click({ timeout: 15000 })
await tel[0].getByText('Risposta registrata').waitFor({ timeout: 5000 })
esito('senza rete il telefono tiene la risposta', await tel[1].getByText('Invio in corso').isVisible())
await foto(tv, 'tv-domanda'); await foto(tel[0], 'telefono-risposta'); await foto(regia, 'regia-squizz')
await tel[0].reload()
await tel[0].locator('.sq-opzioni .scelta', { hasText: 'Quella giusta' }).waitFor({ timeout: 8000 })
esito('una ricarica non perde la risposta', true)
senzaRete.delete(2)
await tel[1].getByText('Risposta registrata').waitFor({ timeout: 5000 })
esito('tornata la rete, la risposta parte da sola', true)
await tv.locator('.sq-opzioni .giusta', { hasText: 'Quella giusta' }).waitFor({ timeout: 20000 })
await foto(tv, 'tv-risultato')
await tel[0].getByText('+10 punti').waitFor({ timeout: 6000 })
await tel[1].getByText('+9 punti').waitFor({ timeout: 6000 })
await tel[2].getByText('Sbagliata.').waitFor({ timeout: 6000 })
esito('esito su ogni telefono', true)
await foto(tel[2], 'telefono-sbagliata')

// Il minimo ammesso, solo per far durare meno la prova.
await fetch('http://localhost:3111/rpc/squizz_regia', {
  method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${gettone('00000000-0000-0000-0000-000000000000')}` },
  body: JSON.stringify({ azione: 'tempi', valori: { tempo_s: 5, pausa_s: 3 } }),
})
await domanda(2)
await tasto(regia, 'Annulla: Domanda 2').click()
await tasto(regia, 'Sì').click()
await domanda(3)
esito('annullo e domanda dopo', true)

// Errore scoperto dopo: si annulla la domanda 1 mentre è uscita la 3, poi ci si ripensa.
const punti1 = async () => {
  const r = await fetch('http://localhost:3111/punti?gioco=eq.squizz&motivo=eq.Squizz%201994&select=punti,riferimento', { headers: { authorization: `Bearer ${gettone('00000000-0000-0000-0000-000000000000')}` } })
  return (await r.json()).reduce((s, x) => s + x.punti, 0)
}
const prima = await punti1()
await tasto(regia, "C'era un errore in una domanda passata?").click()
await regia.getByRole('button', { name: 'Domanda 1', exact: true }).click()
await foto(regia, 'regia-annulla')
await tasto(regia, 'Sì').click()
await regia.getByRole('button', { name: 'Domanda 1, annullata' }).waitFor({ timeout: 8000 })
const dopo = await punti1()
await regia.getByRole('button', { name: 'Domanda 1, annullata' }).click()
await tasto(regia, 'Sì').click()
await regia.getByRole('button', { name: 'Domanda 1', exact: true }).waitFor({ timeout: 8000 })
esito('annullo e ripristino di una domanda passata', prima === 19 && dopo === 0 && (await punti1()) === 19, `${prima}, ${dopo}`)
esito('l\'elenco mostra solo numeri', !/finta|Quella/.test(await regia.locator('body').innerText()))

// La TV sparisce: i telefoni mandano avanti da soli.
await tv.close()
await Promise.all(tel.map((p) => p.locator('.sq-telefono h2 span:last-child', { hasText: /^4$/ }).waitFor({ timeout: 45000 })))
esito('senza TV il gioco va avanti lo stesso', true)

// Pausa cambiando modulo e ripresa.
await tasto(regia, 'Classifica').click()
await tel[0].locator('.classifica').waitFor({ timeout: 10000 })
await tasto(regia, 'Squizz').click()
await tasto(regia, 'Riprendi').click({ timeout: 25000 })
await Promise.all(tel.map((p) => p.locator('.sq-telefono h2 span:last-child', { hasText: /^5$/ }).waitFor({ timeout: 45000 })))
esito('cambio modulo, pausa e ripresa', true)

// Prezzo a molti zeri: tasti per le migliaia, invio automatico per chi si scorda di confermare.
await tasto(regia, 'Ferma dopo questa').click()
await regia.getByRole('button', { name: '1997', exact: true }).click()
// Senza TV né diretta l'esito arriva con la lettura periodica: serve una pausa normale.
await regia.getByRole('button', { name: '10 s', exact: true }).last().click()
await tasto(regia, 'Avvia il 1997').click()
const campo = (p) => p.getByLabel('Il tuo prezzo in lire')
await Promise.all(tel.slice(0, 3).map((p) => campo(p).waitFor({ timeout: 25000 })))
await campo(tel[0]).fill('45'); await tasto(tel[0], 'miliardi').click()
esito('45 miliardi si leggono', await campo(tel[0]).inputValue() === '45.000.000.000' && await tel[0].getByText('45 miliardi di lire').isVisible())
await foto(tel[0], 'telefono-prezzo')
await campo(tel[1]).fill('2500'); await tasto(tel[1], 'mila').click()
await campo(tel[2]).fill('123456'); esito('troppi zeri non si possono mettere', await tasto(tel[2], 'miliardi').isDisabled())
await tasto(tel[0], 'Conferma').click({ timeout: 5000 })
await tel[0].getByText('Risposta registrata: 45.000.000.000 lire').waitFor({ timeout: 5000 })
await tel[1].getByText('Risposta registrata: 2.500.000 lire').waitFor({ timeout: 15000 })
esito('chi non conferma non perde il prezzo scritto', true)
await tel[0].getByText('+10 punti').waitFor({ timeout: 15000 })
esito('il più vicino prende il massimo', true)
await foto(tel[0], 'telefono-prezzo-esito')

// Altri brani: servono gli estratti, quindi si finge che la TV li abbia.
await tasto(regia, 'Ferma dopo questa').click()
const rpc = (azione, valori) => fetch('http://localhost:3111/rpc/squizz_regia', {
  method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${gettone('00000000-0000-0000-0000-000000000000')}` }, body: JSON.stringify({ azione, valori }),
})
await rpc('brani', { pronti: true })
await tasto(regia, 'Altri 5 brani del 1997').click({ timeout: 25000 })
await tel[0].locator('.sq-telefono h2 span:last-child', { hasText: 'extra 1' }).waitFor({ timeout: 25000 })
await foto(regia, 'regia-extra')
esito('altri brani a richiesta', true)
esito('nessun errore in pagina', errori.length === 0, errori.join(' | '))
await browser.close()
process.exit(falliti ? 1 : 0)
