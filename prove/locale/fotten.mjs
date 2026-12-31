// Torneo di Fotten in locale: TV, tablet e quattro telefoni, con un gioco finto che parla come quello vero.
import { apri, esito, fine, foto, leggi, manda, rpc, scheda, senzaRete, tasto } from './attrezzi.mjs'

const GIOCO = 'https://fotten.prova'
/** Un incontro dura due secondi e vince chi sta a sinistra. Ripete il risultato finché non sente "ricevuto". */
const pagina = `<!doctype html><body style="margin:0;background:#402;color:#fd2;font:60px sans-serif"><p id="p">GIOCO FINTO</p><script>
let s = null, finiti = {}, inSospeso = {}
const di = (tipo, x) => parent.postMessage({ fonte: 'fotten', v: 1, tipo, ...x }, '*')
const stato = () => di('gioco', { stanza: 'QWER', schermo: s?.scena === 'gioco' ? 'lotta' : 'attesa', occupata: s?.scena === 'gioco', suono: true })
addEventListener('message', (e) => {
  const m = e.data
  if (m?.fonte !== 'anticapodano') return
  if (m.tipo === 'ricevuto') return void delete inSospeso[m.partita]
  s = m
  p.textContent = s.scena + ' ' + s.volume + ' ' + (s.incontro ? s.incontro.lati.map((x) => s.giocatori.find((g) => g.id === x)?.sigla).join(' ') : 'libera') + (document.hasFocus() ? ' fuoco' : '')
  const k = s.incontro && s.incontro.id + s.incontro.tentativo
  if (s.scena === 'gioco' && k && !finiti[k]) { finiti[k] = 1; const i = s.incontro; stato(); setTimeout(() => {
    const partita = crypto.randomUUID()
    inSospeso[partita] = { partita, incontro: i.id, tentativo: i.tentativo, finita_il: new Date().toISOString(), modo: 'versus', squadre: false, durata_s: 2, arena: 'finta',
      partecipanti: i.lati.map((id, lato) => ({ id, tipo: 'giocatore', lato, esito: lato ? 'perso' : 'vinto', round: lato ? 1 : 2, lottatore: 'x', lottatore_nome: 'X' })) }
  }, 2000) }
})
setInterval(() => { stato(); Object.values(inSospeso).forEach((r) => di('risultato', r)) }, 500)
</script>`
const pad = '<!doctype html><body style="margin:0;background:#024;color:#fff;font:30px sans-serif"><p id="p"></p><script>p.textContent = "PAD " + location.search + location.hash + " " + innerWidth + "x" + innerHeight</script>'
const conGioco = async (p) => { await p.context().route(`${GIOCO}/**`, (r) => r.fulfill({ contentType: 'text/html', body: r.request().url().includes('pad.html') ? pad : pagina })); return p }

const regia = await apri('regia.html', 0, { width: 1280, height: 720 })
// Blocco "schermo acceso" finto, che non dipende dal browser di prova: si vede che la TV ne tenga uno anche mentre si combatte.
const annota = (ctx) => ctx.addInitScript(() => {
  window.blocchi = []
  const request = async (type) => { const b = { type, released: false, release: async () => { b.released = true } }; window.blocchi.push(b); return b }
  Object.defineProperty(navigator, 'wakeLock', { value: { request } })
})
const tv = await conGioco(await apri('tv.html', 0, { width: 1280, height: 720 }, { strade: annota }))
await tasto(tv, 'Accendi la TV').click()
const tel = await Promise.all([1, 2, 3, 4].map(async (n) => conGioco(await apri('', n, { width: 360, height: 640 }))))
const persone = await leggi('profili?select=id,nome,sigla&order=nome')
const nome = (id) => persone.find((p) => p.id === id).nome
const telDi = (id) => tel[Number(id.slice(-1)) - 1]
const stato = async () => (await leggi('fotten_stato'))[0]
const attuale = async () => { const s = await stato(); return s.incontro_id && (await leggi(`fotten_incontri?id=eq.${s.incontro_id}`))[0] }
const quando = async (f, ms = 15000) => { const fino = Date.now() + ms; while (Date.now() < fino) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)) } return false }
const ferma = (p) => p.evaluate(() => { const f = document.querySelector('.regia-finestra .w98-corpo'); return document.documentElement.scrollHeight <= innerHeight && (!f || f.scrollHeight <= f.clientHeight + 1) })
const largo = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

// ---------- Calendario
await scheda(regia, 'Fotten')
await tasto(regia, 'Chi gioca e calendario').click()
for (const p of persone.filter((x) => !/^P[1-4]$/.test(x.nome))) await regia.locator('.regia-persone').getByRole('button', { name: p.nome, exact: true }).click()
await regia.getByRole('group', { name: 'Incontri a testa' }).getByRole('button', { name: '3' }).click()
await foto(regia, 'fotten-regia-calendario'); esito('calendario senza scorrere', await ferma(regia))
await tasto(regia, 'Fai il calendario').click()
esito('quattro persone, tre a testa: sei incontri', await quando(async () => (await leggi('fotten_incontri')).length === 6))
await manda(regia, 'Fotten')
await tv.getByText('Prossimo incontro').waitFor({ timeout: 10000 })
await foto(tv, 'fotten-tv-tabellone')

// ---------- Senza gioco: tutto dalla regia
let i = await attuale()
await telDi(i.a).getByText('Tocca a te').waitFor({ timeout: 10000 }); await foto(telDi(i.a), 'fotten-tel-chiamata')
await tasto(regia, 'Via, si gioca').click()
await tv.getByText('Il risultato lo scrive la regia').waitFor({ timeout: 10000 }); await foto(tv, 'fotten-tv-manuale')
await regia.locator('.ft-regia-esiti').getByRole('button', { name: `Vince ${nome(i.b)}` }).click(); await foto(regia, 'fotten-regia-risultato'); await tasto(regia, '2-0').click()
esito('risultato a mano 2-0, cinque punti', await quando(async () => (await leggi('punti?gioco=eq.fotten')).some((p) => p.profilo_id === i.b && p.punti === 5)))
esito('prima vittoria: un gacha in coda', await quando(async () => (await leggi('palline?gioco=eq.fotten')).some((p) => p.profilo_id === i.b && !p.consegnata_il)))
await tv.getByText('Prossimo incontro').waitFor({ timeout: 10000 })

// ---------- Col gioco: si risponde dal telefono e va tutto da solo
await tasto(regia, 'Impostazioni').click()
await regia.getByLabel('Indirizzo del gioco').fill(`${GIOCO}/`); await tasto(regia, 'Salva').click()
await foto(regia, 'fotten-regia-impostazioni'); await tasto(regia, 'Torna al torneo').click()
esito('la TV carica il gioco e la stanza arriva', await quando(async () => (await stato()).stanza === 'QWER', 20000))
await regia.getByText('Collegato').waitFor({ timeout: 15000 }); await foto(regia, 'fotten-regia'); esito('regia senza scorrere', await ferma(regia))
i = await attuale()
const [uno, due] = [telDi(i.a), telDi(i.b)]
esito('prima il controller vero, il telefono è una beta', await tasto(uno, 'Sono pronto').count() === 1 && await uno.locator('.ft-beta', { hasText: 'beta' }).count() === 1)
await tasto(uno, 'Usa il telefono').click()
await uno.getByText(`Aspettiamo ${nome(i.b)}`).waitFor({ timeout: 8000 })
const finto = uno.frameLocator('iframe[title="Controller di Fotten"]')
await finto.getByText(/PAD \?room=QWER#pad=[0-9a-f]{16}/).waitFor({ timeout: 10000 })
const misure = await finto.locator('#p').textContent()
esito('controller di lato, nella stanza giusta', /640x3\d\d$/.test(misure), misure.replace(/pad=\w+/, 'pad=...'))
await foto(uno, 'fotten-tel-pad')
await tv.getByText(`Manca solo ${nome(i.b)}`).waitFor({ timeout: 8000 })
esito('finché manca uno il gioco resta coperto dalla VS', (await tv.locator('.ft-sopra .ft-vs').count()) === 1)
await foto(tv, 'fotten-tv-versus')
await tasto(due, 'Sono pronto').click()
const gioco = tv.frameLocator('iframe[aria-label="Fotten"]')
const sigla = (id) => persone.find((p) => p.id === id).sigla
await gioco.getByText(`gioco 80 ${sigla(i.a)} ${sigla(i.b)}`).waitFor({ timeout: 12000 })
esito('in due si parte: il tabellone lascia il posto al gioco', (await tv.locator('.ft-sopra').count()) === 0)
esito('il gioco ha il fuoco', await quando(async () => /fuoco/.test(await gioco.locator('#p').textContent()), 5000))
await tv.mouse.move(640, 360)
esito('niente cursore sul gioco: il mouse resta alla TV', await tv.evaluate(() => { const e = document.elementFromPoint(640, 360); return e.tagName !== 'IFRAME' && getComputedStyle(e).cursor === 'none' }))
esito('mentre si combatte lo schermo resta acceso', await tv.evaluate(() => window.blocchi.some((b) => b.type === 'screen' && !b.released)))
await foto(tv, 'fotten-tv-gioco')
esito('il risultato si segna da solo', await quando(async () => { const [x] = await leggi(`fotten_incontri?id=eq.${i.id}`); return x.stato === 'fatto' && x.vincitore === i.a && !x.a_mano }))
esito('vinto 2-1: quattro punti', await quando(async () => (await leggi(`punti?gioco=eq.fotten&riferimento=eq.incontro:${i.id}`)).map((x) => `${x.profilo_id === i.a} ${x.punti}`).join() === 'true 4'))
esito('una partita sola anche se la ripete', (await leggi('fotten_partite')).length === 1)
await tv.getByText('Prossimo incontro').waitFor({ timeout: 20000 })
await gioco.getByText('riposo').waitFor({ timeout: 5000 })
esito('si torna al tabellone e il gioco riposa', (await attuale()).id !== i.id)
esito('sul telefono il controller si chiude', await quando(async () => !(await uno.locator('.ft-pad').count())))
await foto(uno, 'fotten-tel-dopo')

// ---------- Il gioco si ricarica subito dopo il risultato: non deve riaprire l'incontro finito
i = await attuale()
await rpc('fotten_regia', { azione: 'imposta', valori: { pausa_s: 60 } })
await tasto(regia, 'Via, si gioca').click()
await quando(async () => (await leggi(`fotten_incontri?id=eq.${i.id}`))[0].stato === 'fatto')
await rpc('fotten_regia', { azione: 'ricarica', valori: {} })
esito('ricaricato dopo il risultato va al tabellone', await quando(async () => (await stato()).fase === 'tabellone', 12000))
await rpc('fotten_regia', { azione: 'imposta', valori: { pausa_s: 10 } })
await gioco.getByText('riposo').waitFor({ timeout: 8000 })

// ---------- La rete cade mentre finisce l'incontro: il risultato aspetta sul Mac
i = await attuale()
await tasto(regia, 'Via, si gioca').click()
await gioco.getByText('gioco 80').waitFor({ timeout: 12000 })
senzaRete.add(0); await new Promise((r) => setTimeout(r, 5000))
const prima = (await leggi(`fotten_incontri?id=eq.${i.id}`))[0].stato
senzaRete.delete(0)
esito('risultato salvo dopo un buco di rete', prima === 'da_fare' && await quando(async () => (await leggi(`fotten_incontri?id=eq.${i.id}`))[0].stato === 'fatto', 25000), prima)

// ---------- Correzioni, partita libera, altro in onda
await tv.getByText('Prossimo incontro').waitFor({ timeout: 25000 })
await regia.locator('.regia-chi button', { hasText: 'vince' }).first().click({ timeout: 15000 })
await foto(regia, 'fotten-regia-incontro'); esito('scheda senza scorrere', await ferma(regia))
await tasto(regia, 'Da rigiocare').click(); await tasto(regia, 'Sì').click()
esito('rigiocare lo rimette per primo', await quando(async () => { const x = await attuale(); return x?.id === i.id && x.tentativo === 2 }))
await tasto(regia, 'Torna al torneo').click()
await tasto(regia, 'Partita libera').click(); await tasto(regia, 'Sì').click()
await gioco.getByText('gioco 80 libera').waitFor({ timeout: 12000 })
await tasto(tel[3], 'Gioca col telefono').click({ timeout: 8000 }); await tel[3].locator('.ft-pad iframe').waitFor({ timeout: 8000 })
await tasto(tel[3], 'Esci').click(); await tasto(tel[3], 'Gioca col telefono').waitFor()
await rpc('fotten_regia', { azione: 'tabellone', valori: {} })
await tv.getByText('Prossimo incontro').waitFor({ timeout: 10000 })
await manda(regia, 'Classifica'); await tv.locator('.classifica-tv').waitFor({ timeout: 10000 })
esito('altro in onda: niente gioco sotto', !(await tv.locator('iframe').count()))

// ---------- Fine del torneo
for (const x of await leggi('fotten_incontri?stato=eq.da_fare&order=ordine')) await rpc('fotten_regia', { azione: 'risultato', valori: { id: x.id, vincitore: [x.a, x.b].find((id) => nome(id) === 'P1') ?? x.a } })
for (const x of await leggi('fotten_incontri?stato=eq.fatto')) if ([x.a, x.b].some((id) => nome(id) === 'P1')) await rpc('fotten_regia', { azione: 'risultato', valori: { id: x.id, vincitore: [x.a, x.b].find((id) => nome(id) === 'P1') } })
await scheda(regia, 'Fotten'); await manda(regia, 'Fotten')
await tv.getByText('Vince il torneo').waitFor({ timeout: 10000 }); await foto(tv, 'fotten-tv-fine')
await tel[0].getByText('Hai vinto tu!').waitFor({ timeout: 10000 }); await foto(tel[0], 'fotten-tel-fine')
await tasto(regia, 'Un gacha a P1').click(); await tasto(regia, 'Sì').click()
esito('il gacha va in coda', await quando(async () => { const p = await leggi('palline?gioco=eq.fotten&riferimento=eq.torneo'); return p.length === 1 && !p[0].consegnata_il }))
esito('più uno a chi ha vinto almeno una volta', await quando(async () => { const [p, x] = await Promise.all([leggi('palline?gioco=eq.fotten&riferimento=neq.torneo'), leggi('fotten_incontri?stato=eq.fatto')]); return p.length === new Set(x.map((y) => y.vincitore).filter(Boolean)).size }))
await foto(regia, 'fotten-regia-fine')
await tasto(tel[1], 'Cambia').click(); await tel[1].getByLabel('Nome in gioco').fill('BOTTE'); await tasto(tel[1], 'Salva').click()
await tel[1].getByText('In gioco ti chiami BOTTE').waitFor({ timeout: 8000 })
await scheda(regia, 'Serata'); await foto(regia, 'fotten-regia-serata'); esito('Serata senza scorrere', await ferma(regia))
esito('niente scorrimento laterale', (await Promise.all([regia, ...tel].map(largo))).every(Boolean))
await fine()
