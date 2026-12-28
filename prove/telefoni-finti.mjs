// Prova della base con telefoni finti: 1 TV, 1 regia, N ospiti su connessione lenta, contro il database vero.
// Uso: INVITO=... REGIA=... node prove/telefoni-finti.mjs   (dopo `npm run build` e `npm run preview`)
// Gira in modalità test: materiale finto, e alla fine punti e giochi della festa tornano com'erano.
// Crea profili che iniziano per "prova-": vanno cancellati a fine prova (vedi CLAUDE.md).
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const BASE = process.env.BASE ?? 'http://localhost:4173/anticapodano-2026/'
const N = Number(process.env.N ?? 10)
const FOTO = process.env.FOTO
const { INVITO, REGIA } = process.env
const giro = Date.now().toString(36)
// Casuale: il repository è pubblico e tra i profili di prova c'è anche una regia.
const PASSWORD = crypto.randomUUID()
let falliti = 0
const avvio = Date.now()
const esito = (nome, ok, extra = '') => { extra += ` [${Math.round((Date.now() - avvio) / 1000)} s]`; if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', nome, extra) }

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined
const browser = await chromium.launch({ proxy })
const errori = []
const diretta = new Set()

async function apri(pagina, codice, nome, viewport, lenta) {
  const ctx = await browser.newContext({ viewport, ignoreHTTPSErrors: !!proxy, deviceScaleFactor: 1 })
  const p = await ctx.newPage()
  p.on('websocket', (ws) => { let n = 0; ws.on('framereceived', () => n++ || (diretta.add(nome))) })
  p.on('pageerror', (e) => errori.push(`${nome}: ${e.message}`))
  if (lenta) {
    const cdp = await ctx.newCDPSession(p)
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 250, downloadThroughput: 1e5, uploadThroughput: 4e4 })
  }
  await p.goto(`${BASE}${pagina}?invito=${codice}`)
  await p.getByLabel('Il tuo nome').fill(nome)
  await p.getByLabel('Password').fill(PASSWORD)
  await p.getByRole('button', { name: 'Entra' }).click()
  return p
}
const scheda = (nome) => regia.locator('.regia-schede, .regia-barra').getByRole('button', { name: nome }).first().click()
const manda = async (modulo) => { await regia.getByRole('button', { name: /^In onda/ }).click(); await regia.getByRole('menuitem', { name: modulo }).click() }
const foto = (p, n) => FOTO && p.screenshot({ path: `${FOTO}/${n}.png` })

const regia = await apri('regia.html', REGIA, `Prova regia ${giro}`, { width: 1180, height: 820 })
await regia.getByText('Manda in onda').waitFor()
await scheda('Facce, test')
const spenta = await regia.getByRole('button', { name: 'Accendi il test' }).waitFor({ timeout: 15000 }).then(() => true, () => false)
if (!spenta) { console.log('FAIL il test è già acceso: qualcuno sta provando, mi fermo'); await browser.close(); process.exit(1) }
await regia.getByRole('button', { name: 'Accendi il test' }).click()
await regia.getByRole('button', { name: 'Sì', exact: true }).click()
await regia.locator('.in-prova').waitFor({ timeout: 15000 })
esito('modalità test accesa', true)
const tv = await apri('tv.html', REGIA, `Prova regia ${giro}`, { width: 1920, height: 1080 })
await tv.getByRole('button', { name: 'Accendi la TV' }).click()
const telefoni = await Promise.all(Array.from({ length: N }, (_, i) =>
  apri('', INVITO, `Prova ${giro} ${i}`, { width: 375, height: 700 }, i !== 5)))
await Promise.all(telefoni.map((p) => p.locator('.casa').waitFor({ timeout: 30000 })))
esito(`${N} ospiti entrati`, true)
await foto(telefoni[0], 'telefono-casa')

await scheda('Salute')
await regia.getByText('mostra Conto alla rovescia').waitFor({ timeout: 15000 })
esito('la regia vede la TV', true)

// Cambio modulo: quanto ci mettono TV e telefoni
let t = Date.now()
await manda('Classifica')
const tempi = await Promise.all([tv, ...telefoni].map(async (p) => {
  await p.locator('h2', { hasText: /CLASSIFICA/ }).first().waitFor({ timeout: 15000 })
  return Date.now() - t
}))
esito('cambio modulo ovunque', true, `TV ${tempi[0]} ms, telefoni max ${Math.max(...tempi.slice(1))} ms`)

// Punti
await scheda('Punti')
await regia.locator('.punti-persone').getByRole('button', { name: `Prova ${giro} 3` }).click()
await regia.getByRole('button', { name: '+5', exact: true }).click()
await telefoni[3].locator('.conto', { hasText: /^5 punti/ }).waitFor({ timeout: 32000 })
esito('punti assegnati e visti sul telefono', true)
await foto(regia, 'regia'); await foto(tv, 'tv-classifica')
await regia.getByRole('button', { name: 'Annulla' }).first().click()
await telefoni[3].locator('.conto', { hasText: /^0 punti/ }).waitFor({ timeout: 32000 })
esito('punti annullati', true)

// Annuncio
await scheda('Annunci')
await regia.getByRole('button', { name: 'A TAVOLA!' }).click()
await tv.locator('.tv-annuncio', { hasText: 'A TAVOLA!' }).waitFor({ timeout: 10000 })
esito('annuncio in TV', true)
await regia.getByRole('button', { name: 'Togli' }).click()
await tv.locator('.tv-annuncio').waitFor({ state: 'detached', timeout: 15000 })
await manda('Conto alla rovescia')
await tv.getByText('ALLA MEZZANOTTE').waitFor({ timeout: 10000 })
await foto(tv, 'tv-attesa')

// Ruota: la leva parte dal telefono lento, l'esito arriva insieme in TV. Poi si annulla tutto.
await scheda('Ruota')
await regia.locator('main').getByRole('button', { name: `Prova ${giro} 0` }).click()
await telefoni[0].getByText('Tocca a te').waitFor({ timeout: 15000 })
t = Date.now()
await telefoni[0].getByRole('button', { name: 'Tira la leva' }).click()
await tv.getByText(`Gira Prova ${giro} 0`).waitFor({ timeout: 8000 })
esito('Ruota: dalla leva alla TV', true, `${Date.now() - t} ms`)
await tv.getByText(`Gira Prova ${giro} 0`).waitFor({ state: 'detached', timeout: 20000 })
await foto(tv, 'tv-rota'); await foto(regia, 'regia-rota')
await regia.getByRole('button', { name: 'Annulla il giro' }).click()
await regia.getByRole('button', { name: 'Sì', exact: true }).click()

// Asta: tutti i telefoni offrono insieme, una sola offerta resta in testa e tutti vedono la stessa.
await scheda('Asta')
await regia.getByRole('button', { name: 'Apri il primo lotto' }).click()
await Promise.all(telefoni.map((p) => p.getByRole('button', { name: '10.000' }).first().waitFor({ timeout: 15000 })))
await Promise.all(telefoni.map((p) => p.getByRole('button', { name: '10.000' }).first().click({ timeout: 5000 }).catch(() => undefined)))
await tv.locator('.asta-puntate li').first().waitFor({ timeout: 8000 })
esito('asta: puntate insieme', true, `${await tv.locator('.asta-puntate li').count()} in elenco`)
await tv.getByText('AGGIUDICATO!').waitFor({ timeout: 90000 })
esito('asta: aggiudicato', true)
await foto(tv, 'tv-asta')
await manda('Conto alla rovescia')

// Anno in TV, poi le icone: votano tutti insieme, anche dai telefoni lenti.
await scheda('Anni')
await regia.getByRole('button', { name: '1990', exact: true }).click()
await regia.getByRole('button', { name: 'Avvia il 1990' }).click()
await tv.locator('.anni-apertura').waitFor({ timeout: 10000 }); await foto(tv, 'tv-anno-apertura')
await regia.getByRole('button', { name: 'Avanti' }).click({ timeout: 10000 })
await tv.locator('.anni-numero').waitFor({ timeout: 10000 }); await foto(tv, 'tv-anno')
esito('anno in TV', true)
await scheda('Icone')
await regia.getByRole('button', { name: 'Avvia le icone del 1990' }).click()
await Promise.all(telefoni.map(async (p, i) => { await p.locator('.icone-telefono button').nth(i % 3 ? 0 : 1).click({ timeout: 15000 }); await p.getByText('Votato!').waitFor({ timeout: 10000 }) }))
await tv.getByText(`Vota dal telefono: ${N}`).waitFor({ timeout: 8000 })
await foto(tv, 'tv-icone'); await foto(telefoni[0], 'telefono-icone')
await tv.locator('.icone-vincitrice').waitFor({ timeout: 40000 }); await foto(tv, 'tv-icone-esito')
esito('icone: dieci voti insieme', true)
await manda('Conto alla rovescia')

// Rete che cade su un telefono proprio mentre parte il finale
await telefoni[5].context().setOffline(true)
await telefoni[5].getByText('Rete assente').waitFor({ timeout: 32000 })
esito('il telefono senza rete lo dice', true)
await scheda('Annunci')
await regia.getByRole('button', { name: /Prova: mezzanotte/ }).click()
await tv.locator('.finale').waitFor({ timeout: 30000 })
await telefoni[5].context().setOffline(false)
await Promise.all(telefoni.map((p) => p.locator('.finale').waitFor({ timeout: 30000 })))
esito('ultimo minuto su tutti gli schermi, anche su quello tornato in rete', true)
const cifra = (p) => p.locator('.finale .cifroni').getAttribute('aria-label')
const viste = (await Promise.all([tv, ...telefoni].map(cifra))).map(Number)
esito('stesso numero ovunque (scarto max 1 s)', Math.max(...viste) - Math.min(...viste) <= 1, viste.join(' '))
await tv.waitForFunction(() => Number(document.querySelector('.finale .cifroni')?.getAttribute('aria-label')) <= 7, null, { timeout: 40000 })
await foto(tv, 'tv-finale')
await Promise.all([tv, ...telefoni].map((p) => p.getByText('BUON ANNO').waitFor({ timeout: 30000 })))
esito('arriva il 2000', true)
await foto(tv, 'tv-duemila'); await foto(telefoni[0], 'telefono-duemila')
await regia.getByRole('button', { name: 'Rimetti la mezzanotte vera' }).click()
await telefoni[0].locator('.casa').waitFor({ timeout: 15000 })
esito('mezzanotte vera ripristinata', true)
await scheda('Facce, test')
await regia.getByRole('button', { name: 'Spegni il test' }).click()
await regia.getByRole('button', { name: 'Sì', exact: true }).click()
await Promise.all([tv, ...telefoni].map((p) => p.locator('.in-prova').waitFor({ state: 'detached', timeout: 32000 })))
esito('modalità test spenta ovunque', true)

// Chi non è regia non comanda
await telefoni[1].goto(`${BASE}regia.html`)
await telefoni[1].getByText('solo per la regia').waitFor()
esito('la regia è chiusa agli ospiti', true)

console.log(`     Realtime attivo su ${diretta.size} pagine`)
esito('nessun errore in pagina', errori.length === 0, errori.join(' | '))
await browser.close()
process.exit(falliti ? 1 : 0)
