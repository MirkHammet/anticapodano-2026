// Lo Squizz con telefoni finti contro il database vero: 1 TV, 1 regia, N ospiti (tutti lenti tranne uno), tre domande.
// Uso: INVITO=... REGIA=... node prove/squizz-telefoni.mjs   (dopo `npm run build` e `npm run preview`)
// Usa domande vere, quindi non stampa e non fotografa mai il contenuto. Alla fine azzera l'anno provato: non lanciarla
// su un anno già giocato. Crea profili "prova-" da cancellare (vedi CLAUDE.md).
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const BASE = process.env.BASE ?? 'http://localhost:4173/anticapodano-2026/'
const ANNO = process.env.ANNO ?? '1996'
const N = Number(process.env.N ?? 10)
const { INVITO, REGIA } = process.env
const giro = Date.now().toString(36)
const PASSWORD = crypto.randomUUID()
const avvio = Date.now()
let falliti = 0
const esito = (nome, ok, extra = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', nome, extra, `[${Math.round((Date.now() - avvio) / 1000)} s]`) }
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined
const browser = await chromium.launch({ proxy })
const errori = []

async function apri(pagina, codice, nome, viewport, lenta) {
  const ctx = await browser.newContext({ viewport, ignoreHTTPSErrors: !!proxy })
  const p = await ctx.newPage()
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
const tasto = (p, name, exact = false) => p.getByRole('button', { name, exact })
const scheda = (nome) => regia.locator('.regia-schede, .regia-barra').getByRole('button', { name: nome }).first().click()
const manda = async (modulo) => { await tasto(regia, /^In onda/).click(); await regia.getByRole('menuitem', { name: modulo }).click() }
const numero = (p, n) => p.locator('.sq-telefono h2 span:last-child', { hasText: new RegExp(`^${n}$`) })

const regia = await apri('regia.html', REGIA, `Prova regia ${giro}`, { width: 1152, height: 720 })
await regia.getByText('Manda in onda').waitFor()
const tv = await apri('tv.html', REGIA, `Prova regia ${giro}`, { width: 1920, height: 1080 })
await tasto(tv, 'Accendi la TV').click()
const tel = await Promise.all(Array.from({ length: N }, (_, i) => apri('', INVITO, `Prova ${giro} ${i}`, { width: 375, height: 700 }, i !== 5)))
await Promise.all(tel.map((p) => p.locator('.casa').waitFor({ timeout: 30000 })))
try {
  await scheda('Squizz')
  await tasto(regia, `Squizz ${ANNO}`).click()
  await tasto(regia, '10 s', true).first().click()
  await tasto(regia, '5 s', true).click()
  await tasto(regia, `Avvia il ${ANNO}`).click()
  for (const n of [1, 2, 3]) {
    // La TV è il riferimento: quanto dopo di lei il telefono può rispondere?
    await tv.locator('h2', { hasText: `DOMANDA ${n}` }).waitFor({ timeout: 30000 })
    const t = Date.now()
    const ritardi = await Promise.all(tel.map(async (p) => { await numero(p, n).waitFor({ timeout: 20000 }); return Date.now() - t }))
    esito(`domanda ${n} su tutti i telefoni prima del via`, Math.max(...ritardi) < 2500, `massimo ${Math.max(...ritardi)} ms`)
    const prezzo0 = tel[0].getByLabel('Il tuo prezzo in lire')
    await prezzo0.or(tel[0].locator('.sq-opzioni button').first()).waitFor({ timeout: 12000 })
    if (await prezzo0.isVisible()) {
      esito(`domanda ${n}: immagine del prezzo in TV`, await tv.locator('img.sq-oggetto').evaluate((x) => x.complete && x.naturalWidth > 0, null, { timeout: 5000 }))
    }
    if (n === 2) {
      await tel[5].context().setOffline(true)
      setTimeout(() => tel[5].context().setOffline(false), 5000)
    }
    await Promise.all(tel.map(async (p, i) => {
      const o = p.locator('.sq-opzioni button').nth(i % 4), prezzo = p.getByLabel('Il tuo prezzo in lire')
      await o.or(prezzo).waitFor({ timeout: 12000 })
      if (await prezzo.isVisible()) { await prezzo.fill(String(1000 * (i + 1))); await tasto(p, 'Conferma').click() } else await o.click()
      await p.getByText('Risposta registrata').waitFor({ timeout: 12000 })
    }))
    esito(`domanda ${n}: ${N} risposte registrate${n === 2 ? ', una da un telefono rimasto 5 secondi senza rete' : ''}`, true)
    await tasto(regia, 'Avanti', true).click()
    await Promise.all(tel.map((p) => p.locator('.sq-piede', { hasText: /punti|Giusta|Sbagliata/ }).waitFor({ timeout: 15000 })))
    const visti = await Promise.all(tel.map((p) => p.locator('.sq-piede').innerText()))
    esito(`domanda ${n}: esito su tutti i telefoni`, visti.every((v) => /Giusta|Sbagliata/.test(v)))
  }
  await regia.getByRole('button', { name: '1', exact: true }).click()
  await tasto(regia, 'Sì', true).click()
  await tasto(regia, 'Domanda 1, annullata').waitFor({ timeout: 8000 })
  await tv.getByText(`Domanda 1 del ${ANNO}: non vale`).waitFor({ timeout: 8000 })
  esito('domanda passata annullata e annunciata in TV', true)
} catch (e) {
  esito('prova interrotta', false, e.message.split('\n')[0])
} finally {
  await manda('Conto alla rovescia')
  await tasto(regia, `Rigioca il ${ANNO} da capo`).click()
  await tasto(regia, 'Sì', true).click()
  await tasto(regia, `Squizz ${ANNO}`).click({ timeout: 10000 })
  await tasto(regia, '15 s', true).first().click()
  await tasto(regia, '7 s', true).click()
  await scheda('Serata')
  await tasto(regia, ANNO, true).click()
  await manda('Conto alla rovescia')
  await tel[0].locator('.casa').waitFor({ timeout: 10000 })
  esito('anno azzerato e serata rimessa a posto', true)
}
esito('nessun errore in pagina', errori.length === 0, errori.join(' | '))
await browser.close()
process.exit(falliti ? 1 : 0)
