// Modalità test, anno in TV e scontro tra icone in locale: TV, tablet e quattro telefoni.
import { apri, cambia, esito, fine, foto, leggi, manda, rpc, scheda, tasto } from './attrezzi.mjs'

const regia = await apri('regia.html', 0, { width: 1152, height: 720 })
const tv = await apri('tv.html', 0, { width: 1920, height: 1080 })
await tasto(tv, 'Accendi la TV').click()
const tel = await Promise.all([1, 2, 3, 4].map((n) => apri('', n, { width: 375, height: 700 })))
const tutti = [regia, tv, ...tel]
const io = '00000000-0000-0000-0000-000000000001'
await rpc('gacha_regia', { azione: 'dai', valori: { chi: [io], richiesta: 'festa' } })
await tel[0].getByText('Hai un gacha da aprire').waitFor({ timeout: 10000 })

await scheda(regia, 'Facce, test'); await tasto(regia, 'Accendi il test').click(); await tasto(regia, 'Sì').click()
await Promise.all(tutti.map((p) => p.getByText('MODALITÀ TEST', { exact: true }).first().waitFor({ timeout: 15000 })))
await Promise.all([tv, ...tel].map((p) => p.locator('.in-prova').waitFor({ timeout: 15000 })))
esito('la scritta di test è su tutti gli schermi', true)
await tel[0].getByText('Hai un gacha da aprire').waitFor({ state: 'detached', timeout: 10000 })
esito('i gacha della festa sono da parte', (await leggi('palline?gioco=neq.antinatale')).length === 0)
await tasto(regia, 'Spegni il test').waitFor({ timeout: 10000 })
await foto(regia, 'prova-regia'); await foto(tel[0], 'prova-telefono')

// ---------- anno in TV
// L'anno zero viene prima degli altri.
await scheda(regia, 'Anni'); await tasto(regia, /^1989$/).click()
await tasto(regia, 'Avvia il 1989').click()
await tv.getByText('Apertura finta').waitFor({ timeout: 10000 }); await tv.waitForTimeout(400); await foto(tv, 'anni-zero')
await tasto(regia, 'Avanti').click({ timeout: 10000 }); await tv.getByText('Titolo lungo di una pagina').waitFor({ timeout: 10000 })
await foto(tv, 'anni-zero-pagina')
esito('si parte dal 1989', (await leggi('anni_stato'))[0].anno === 1989)
await tasto(regia, /^1991$/).click()
await tasto(regia, 'Avvia il 1991').click()
await tv.getByText('Apertura finta').waitFor({ timeout: 10000 }); await foto(tv, 'anni-apertura'); await foto(tel[0], 'anni-telefono')
await tv.getByText('1/3').waitFor({ timeout: 15000 })
esito('dopo l\'apertura la TV va avanti da sola', true)
await foto(tv, 'anni-pagina')
// Prima si ferma, altrimenti la TV può girare pagina da sola nello stesso momento.
await tasto(regia, 'Fermati qui').click(); await regia.getByText('fermo', { exact: false }).first().waitFor({ timeout: 8000 })
if (!(await tv.getByText('2/3').count())) await tasto(regia, 'Avanti').click({ timeout: 10000 })
await tv.getByText('2/3').waitFor({ timeout: 10000 })
await foto(regia, 'anni-regia')
esito('avanti e pausa dalla regia', (await leggi('anni_stato'))[0].pausa)

// ---------- icone
await scheda(regia, 'Icone')
await tasto(regia, 'Avvia le icone del 1991').click()
await tel[0].getByText('Icona di prova col nome lungo 3').waitFor({ timeout: 12000 })
await tv.getByText('Vota dal telefono: 0').waitFor({ timeout: 10000 })
const vota = (p, quale) => p.locator('.icone-telefono button').nth(quale).click({ timeout: 10000 })
await Promise.all([vota(tel[0], 0), vota(tel[1], 0), vota(tel[2], 1)])
await tel[0].getByText('Votato!').waitFor({ timeout: 6000 })
await vota(tel[2], 0); await tel[2].getByText('Votato!').waitFor({ timeout: 6000 })
await tv.getByText('Vota dal telefono: 3').waitFor({ timeout: 8000 })
await foto(tv, 'icone-voto'); await foto(tel[0], 'icone-telefono'); await foto(regia, 'icone-regia')
const testo = (await Promise.all(tutti.map((p) => p.locator('body').innerText()))).join()
esito('nessuna icona vera durante il test', !/Icona vera|segreto/.test(testo))
await tasto(regia, 'Chiudi il voto').click()
await tv.locator('.icone-vincitrice', { hasText: 'Icona di prova col nome lungo 3' }).waitFor({ timeout: 10000 })
await foto(tv, 'icone-esito'); await foto(tel[0], 'icone-esito-telefono')
esito('tre voti a zero, cambio idea compreso', (await leggi('icone_scontri?order=id.desc&limit=1'))[0].voti_a === 3)
await manda(regia, 'Conto alla rovescia')
await scheda(regia, 'Serata'); await tasto(regia, /^1992$/).click(); await scheda(regia, 'Icone')
await rpc('icone_regia', { azione: 'imposta', valori: { voto_s: 10 } })
await tasto(regia, 'Avvia le icone del 1992').click()
await tel[0].getByText('Icona di prova col nome lungo 5').waitFor({ timeout: 12000 })
await vota(tel[0], 0); await vota(tel[1], 1); await tv.getByText('Pareggio, 1 a 1: si rivota!').waitFor({ timeout: 18000 })
await foto(tv, 'icone-pari'); await foto(tel[0], 'icone-pari-telefono'); await tel[0].getByText('Pareggio!').waitFor({ timeout: 5000 })
await tv.getByText('Vota dal telefono: 0').waitFor({ timeout: 12000 })
esito('pareggio: si rivota con le stesse due', await tel[0].getByText('Icona di prova col nome lungo 5').isVisible())
await vota(tel[0], 0)
await tel[0].getByText('In carica').waitFor({ timeout: 45000 })
esito('dopo le sfidanti arriva la campionessa, senza toccare niente', true)
await foto(tel[0], 'icone-campionessa')

// ---------- annuncio, sopra il conto alla rovescia
await manda(regia, 'Conto alla rovescia'); await scheda(regia, 'Annunci')
await tasto(regia, 'A TAVOLA!').click()
await tv.locator('.tv-annuncio', { hasText: 'Si riparte da qui.' }).waitFor({ timeout: 10000 }); await tv.waitForTimeout(600)
await foto(tv, 'tv-annuncio')
esito('annuncio di cena, poi si riparte', true)
// Durante un gioco l'annuncio è una riga in basso: non deve coprire lo schermo.
await manda(regia, 'Bucio de culo')
const riga = tv.locator('.tv-annuncio.piccolo .ps1-riquadro')
await riga.waitFor({ timeout: 10000 }); await tv.waitForTimeout(600)
esito('annuncio piccolo durante un gioco', (await riga.boundingBox()).height < (await tv.evaluate(() => innerHeight)) / 5)
await foto(tv, 'tv-annuncio-piccolo')
esito('una sola scritta di test in TV', await tv.locator('.in-prova:visible').count() === 1)

// ---------- Squizz sui film: citazioni anche senza estratti, poi colonne sonore
await scheda(regia, 'Serata'); await tasto(regia, /^1991$/).click(); await scheda(regia, 'Squizz')
await tasto(regia, /^Citazioni/).waitFor({ timeout: 10000 })
esito('senza estratti le colonne sono spente e le citazioni no', await tasto(regia, /^Colonne/).isDisabled() && await tasto(regia, /^Citazioni restano 3/).isEnabled())
await rpc('squizz_regia', { azione: 'tempi', valori: { pausa_s: 5 } })
await tasto(regia, /^Citazioni/).click(); await tasto(regia, 'Via: 3 di Citazioni').click()
await tel[0].setViewportSize({ width: 360, height: 560 })
/** Le quattro risposte stanno a schermo e si toccano davvero. */
const inVista = (p) => p.locator('.sq-opzioni button').evaluateAll((b) => b.length === 4 && b.every((x) => {
  const r = x.getBoundingClientRect(), sopra = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
  return x.contains(sopra) && x.scrollHeight <= x.clientHeight + 1 && r.bottom <= document.querySelector('.w98-barra').getBoundingClientRect().top + 1
}))
const numero = async () => (await leggi('squizz_round?order=id.desc&limit=1'))[0]
let stanno = true
for (let k = 1; k <= 3; k++) {
  await tel[0].locator('.sq-telefono h2 span:last-child', { hasText: `extra ${k}` }).waitFor({ timeout: 25000 })
  await tel[0].locator('.sq-opzioni button').nth(3).waitFor({ timeout: 10000 }); await tv.getByText('In che film lo dicono?').waitFor({ timeout: 10000 })
  stanno &&= await inVista(tel[0])
  await foto(tel[0], `film-citazione-${k}-telefono`); await foto(tv, `film-citazione-${k}`)
  if (k === 1) esito('la regia non mostra la battuta', !/Battuta di prova|Film citato|Film sbagliato/.test(await regia.locator('body').innerText()))
  await Promise.all(tel.map((p) => p.locator('.sq-opzioni button').first().click({ timeout: 12000 })))
  await tv.locator('.sq-opzioni .giusta', { hasText: 'Film citato 1991' }).waitFor({ timeout: 25000 })
}
esito('citazioni: le quattro risposte stanno in 360x560, anche con la battuta più lunga', stanno)
await tasto(regia, /^Citazioni finite/).waitFor({ timeout: 20000 })
await rpc('squizz_regia', { azione: 'brani', valori: { pronti: true } })
await tasto(regia, /^Colonne restano 3/).click({ timeout: 15000 }); await tasto(regia, 'Via: 3 di Colonne').click()
await tel[0].getByText('Di che film è questa musica?').waitFor({ timeout: 25000 }); await tel[0].locator('.sq-opzioni button').nth(3).waitFor({ timeout: 10000 })
await tv.getByText('Estratto non trovato').waitFor({ timeout: 10000 })
esito('colonne: risposte a schermo, e la TV dice se manca l\'estratto', await inVista(tel[0]) && (await numero()).tipo === 'colonna')
await foto(tel[0], 'film-colonna-telefono'); await foto(tv, 'film-colonna'); await foto(regia, 'film-regia')
await tasto(regia, 'Ferma dopo questa').click(); await tel[0].setViewportSize({ width: 375, height: 700 })

// ---------- missioni finte, poi si torna alla festa
await rpc('missioni_regia', { azione: 'imposta', valori: { attive: true } })
await rpc('missioni_azione', { azione: 'avanza' })
esito('missioni di prova', (await leggi('missioni?select=titolo')).every((m) => m.titolo.startsWith('Missione di prova')))
await cambia('serata?id=eq.1', { mezzanotte: new Date(Date.now() + 40_000).toISOString() })
await tel[1].locator('.finale .in-prova').waitFor({ timeout: 20000 })
esito('anche l\'ultimo minuto dice che è un test', true)
await scheda(regia, 'Facce, test')
await tasto(regia, 'Spegni il test').click(); await tasto(regia, 'Sì').click()
await Promise.all([tv, ...tel].map((p) => p.locator('.in-prova').waitFor({ state: 'detached', timeout: 15000 })))
await tel[0].getByText('Hai un gacha da aprire').waitFor({ timeout: 10000 })
esito('spento: il gacha della festa è tornato', (await leggi('palline?gioco=neq.antinatale')).length === 1 && (await leggi('icone_scontri')).length === 0 && (await leggi('missioni')).length === 0)
await fine()
