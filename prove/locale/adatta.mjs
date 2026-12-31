// Le quattro risposte dello Squizz devono vedersi tutte, anche lunghissime, su ogni misura di telefono e coi caratteri ingranditi. Testi finti, domanda finta.
import { apri, esito, fine, foto, leggi, scheda, tasto } from './attrezzi.mjs'

const MISURE = [[320, 480], [360, 560], [360, 640], [412, 780]]
const frase = (n) => 'Parole finte abbastanza lunghe da andare a capo più volte senza dire niente di niente, proprio come certe risposte della serata vera, e poi ancora un altro pezzo che non finisce mai per riempire lo schermo'.slice(0, n)
let round = null
const strade = (ctx) => ctx.route(/rest\/v1\/squizz_round/, (r) => (round && r.request().method() === 'GET'
  ? r.fulfill({ status: 200, headers: { 'content-type': 'application/vnd.pgrst.object+json', 'access-control-allow-origin': '*' }, body: JSON.stringify(/order=id/.test(r.request().url()) ? (/pgrst\.object/.test(r.request().headers().accept ?? '') ? round : [round]) : []) }) : r.fallback()))

const regia = await apri('regia.html', 0, { width: 1152, height: 720 })
await scheda(regia, 'Squizz')
await tasto(regia, 'Squizz 1994').click()
await tasto(regia, 'Avvia il 1994').click()
for (let i = 0; i < 100 && !round; i++) { round = (await leggi('squizz_round?order=id.desc&limit=1'))[0]; await regia.waitForTimeout(200) }
const tel = await Promise.all(MISURE.map(([width, height], i) => apri('', i + 1, { width, height }, { strade })))
for (const [i, [domanda, risposta]] of [[40, 12], [90, 40], [130, 60], [180, 60], [130, 90]].entries()) {
  const segno = `Prova ${domanda} ${risposta}`
  round = { ...round, id: 9_000 + i, stato: 'aperto', tipo: 'domanda', inizia_il: new Date().toISOString(), scade_il: new Date(Date.now() + 600_000).toISOString(), risposto: [], testo: `${segno} ${frase(domanda - segno.length - 1)}`, opzioni: [1, 2, 3, 4].map((n) => `${n} ${frase(risposta - 2)}`) }
  await Promise.all(tel.map(async (p, k) => {
    await p.reload(); await p.getByText(segno).waitFor({ timeout: 15000 })
    for (const zoom of MISURE[k][0] < 360 ? [1] : [1, 1.15]) {
      await p.evaluate((z) => { document.documentElement.style.zoom = z; dispatchEvent(new Event('resize')) }, zoom)
      await p.waitForTimeout(250)
      const m = await p.evaluate(() => {
        const corpo = document.querySelector('.sq-telefono .w98-corpo'), c = corpo.getBoundingClientRect()
        const b = [...document.querySelectorAll('.sq-opzioni button')]
        return { livello: corpo.dataset.stretto ?? '0', px: parseFloat(getComputedStyle(b[0]).fontSize), fuori: b.filter((x) => { const r = x.getBoundingClientRect(); return r.bottom > Math.min(c.bottom, innerHeight) + 1 || r.top < c.top - 1 || x.scrollHeight > x.clientHeight + 1 }).length, quante: b.length }
      })
      esito(`${MISURE[k].join('x')} zoom ${zoom}, domanda ${domanda}, risposte ${risposta}`, m.quante === 4 && m.fuori === 0, `livello ${m.livello}, ${m.px}px, fuori ${m.fuori}`)
      if (zoom === 1) await foto(p, `adatta-${MISURE[k].join('x')}-${domanda}-${risposta}`)
    }
  }))
}
await fine()
