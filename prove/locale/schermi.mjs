// Squizz in locale: TV, regia e quattro telefoni.
import { apri, cambia, esito, fine, foto, leggi, manda, rpc, scheda, senzaRete, tasto } from './attrezzi.mjs'

const regia = await apri('regia.html', 0, { width: 1152, height: 720 })
const tv = await apri('tv.html', 0, { width: 1920, height: 1080 })
await foto(tv, 'tv-accensione')
await tasto(tv, 'Accendi la TV').click()
const tel = await Promise.all([1, 2, 3, 4].map((n) => apri('', n, { width: 375, height: 700 })))
await scheda(regia, 'Squizz')
await tasto(regia, 'Squizz 1994').click()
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
esito('senza rete il telefono tiene la risposta', await tel[1].getByText('Non ancora registrata').isVisible())
await foto(tv, 'tv-domanda'); await foto(tel[0], 'telefono-risposta'); await foto(regia, 'regia-squizz')
await tel[0].reload()
await tel[0].locator('.sq-opzioni .scelta', { hasText: 'Quella giusta' }).waitFor({ timeout: 8000 })
esito('una ricarica non perde la risposta', true)
senzaRete.delete(2)
await tel[1].getByText('Risposta registrata').waitFor({ timeout: 5000 })
esito('tornata la rete, la risposta parte da sola', true)
await tv.locator('.sq-opzioni .giusta', { hasText: 'Quella giusta' }).waitFor({ timeout: 20000 })
await foto(tv, 'tv-risultato')
const ordine = await tv.locator('.sq-ordine tbody tr td:nth-child(2) span:last-child').allInnerTexts()
esito('a domanda chiusa la TV mette tutti in ordine', ordine.length === (await leggi('classifica')).length && await tv.locator('.sq-ordine tr.bene').count() === 2 && await tv.locator('.sq-scelti .sq-testa').count() === 3, ordine.join())
await tel[2].locator('.sq-ordine tr.io.male').waitFor({ timeout: 6000 })
await tel[0].getByText('+10 punti').waitFor({ timeout: 6000 })
await tel[1].getByText('+9 punti').waitFor({ timeout: 6000 })
await tel[2].getByText('Sbagliata.').waitFor({ timeout: 6000 })
esito('esito su ogni telefono', true)
await foto(tel[2], 'telefono-sbagliata')

// Il minimo ammesso, solo per far durare meno la prova.
await rpc('squizz_regia', { azione: 'tempi', valori: { tempo_s: 5, pausa_s: 3, quante: 25 } })
await domanda(2)
await tasto(regia, 'Annulla: Domanda 2').click()
await tasto(regia, 'Sì').click()
await domanda(3)
esito('annullo e domanda dopo', true)
// Il promemoria della mezzanotte cade a domanda aperta: aspetta l'esito, e la domanda dopo aspetta lui.
await cambia('serata?id=eq.1', { mezzanotte: new Date(Date.now() + 3600_000).toISOString() })
const promemoria = tv.locator('.tv-promemoria')
await promemoria.waitFor({ timeout: 25000 })
const scoperta = await tv.locator('.sq-opzioni .giusta').count()
await foto(tv, 'tv-promemoria')
await tv.waitForTimeout(5500)
esito('il promemoria sta tra due domande', scoperta === 1 && await promemoria.isVisible() && (await leggi('squizz_round?order=id.desc&limit=1'))[0].stato === 'chiuso')
await domanda(4)
esito('poi si riparte', !(await promemoria.isVisible()))

// Errore scoperto dopo: si annulla la domanda 1 mentre è uscita la 3, poi ci si ripensa.
const punti1 = async () => (await leggi('punti?riferimento=eq.anno:1994&select=punti')).reduce((s, x) => s + x.punti, 0)
const prima = await punti1()
const uno = regia.getByRole('button', { name: '1', exact: true })
await uno.click()
await foto(regia, 'regia-annulla')
await tasto(regia, 'Sì').click()
const annullata = regia.getByRole('button', { name: 'Domanda 1, annullata' })
await annullata.waitFor({ timeout: 8000 })
const dopo = await punti1()
await annullata.click()
await uno.waitFor({ timeout: 8000 })
esito('annullo e ripristino di una domanda passata', prima === 19 && dopo === 0 && (await punti1()) === 19, `${prima}, ${dopo}`)
esito('l\'elenco mostra solo numeri', !/finta|Quella/.test(await regia.locator('body').innerText()))

// La TV sparisce: i telefoni mandano avanti da soli.
await tv.close()
await Promise.all(tel.map((p) => p.locator('.sq-telefono h2 span:last-child', { hasText: /^5$/ }).waitFor({ timeout: 45000 })))
esito('senza TV il gioco va avanti lo stesso', true)

// Pausa cambiando modulo e ripresa.
await manda(regia, 'Classifica'); await regia.locator('.scheda-serata').waitFor({ timeout: 8000 }); await scheda(regia, 'Squizz')
await tel[0].locator('.classifica').waitFor({ timeout: 10000 })
await tasto(regia, /Riprendi il 1994|Continua/).click({ timeout: 25000 })
await Promise.all(tel.map((p) => p.locator('.sq-telefono h2 span:last-child', { hasText: /^6$/ }).waitFor({ timeout: 45000 })))
esito('cambio modulo, pausa e ripresa', true)

// Prezzo a molti zeri: tasti per le migliaia, invio automatico per chi si scorda di confermare.
await tasto(regia, 'Ferma dopo questa').click()
await tasto(regia, 'Squizz 1997').click({ timeout: 25000 })
// Senza TV né diretta l'esito arriva con la lettura periodica: serve una pausa normale.
await regia.getByRole('button', { name: '15 s', exact: true }).last().click()
await tasto(regia, 'Avvia il 1997').click()
const campo = (p) => p.getByLabel('Il tuo prezzo in lire')
await Promise.all(tel.slice(0, 3).map((p) => campo(p).waitFor({ timeout: 25000 })))
await campo(tel[0]).fill('45'); await tasto(tel[0], 'miliardi').click()
esito('45 miliardi si leggono', await campo(tel[0]).inputValue() === '45.000.000.000' && await tel[0].getByText('45 miliardi di lire').isVisible())
await foto(tel[0], 'telefono-prezzo')
await campo(tel[1]).fill('2500'); await tasto(tel[1], 'mila').click()
await campo(tel[2]).fill('123456'); esito('troppi zeri non si possono mettere', await tasto(tel[2], 'miliardi').isDisabled())
const tv2 = await apri('tv.html', 0, { width: 1920, height: 1080 })
await tasto(tel[0], 'Conferma').click({ timeout: 5000 })
await tel[0].getByText('Risposta registrata: 45.000.000.000 lire').waitFor({ timeout: 5000 })
await tel[1].getByText('Risposta registrata: 2.500.000 lire').waitFor({ timeout: 15000 })
esito('chi non conferma non perde il prezzo scritto', true)
await tel[0].getByText('+10 punti').waitFor({ timeout: 15000 })
esito('il più vicino prende il massimo', true)
await foto(tel[0], 'telefono-prezzo-esito')
// La TV si riaccende a esito già uscito.
await tasto(tv2, 'Accendi la TV').click()
await tv2.locator('.sq-contanti img').first().waitFor({ timeout: 10000 }); await tv2.waitForTimeout(1500)
esito('il prezzo si paga in lire vere', await tv2.locator('.sq-contanti img').evaluateAll((i) => i.length > 0 && i.every((x) => x.naturalWidth > 0)))
await foto(tv2, 'tv-prezzo-esito')

// Prezzo esatto: si festeggia, ma accanto alla classifica, che resta leggibile da subito.
await rpc('squizz_regia', { azione: 'azzera', valori: { anno: 1997 } })
await rpc('squizz_regia', { azione: 'tempi', valori: { tempo_s: 15 } })
await rpc('squizz_regia', { azione: 'avvia', valori: { anno: 1997 } })
await Promise.all(tel.slice(0, 2).map((p) => campo(p).waitFor({ timeout: 25000 })))
await campo(tel[0]).fill('48'); await tasto(tel[0], 'miliardi').click(); await tasto(tel[0], 'Conferma').click({ timeout: 10000 })
await campo(tel[1]).fill('2500'); await tasto(tel[1], 'mila').click(); await tasto(tel[1], 'Conferma').click({ timeout: 10000 })
await tv2.locator('.sq-esatto').waitFor({ timeout: 30000 })
await tv2.waitForTimeout(1500)
const festa = await tv2.evaluate(() => {
  const r = (s) => document.querySelector(s).getBoundingClientRect()
  const f = r('.sq-esatto'), botto = r('.sq-esatto > div'), t = document.querySelector('.sq-tabella'), c = t.getBoundingClientRect()
  return {
    scoperta: f.right <= c.left || f.left >= c.right || f.bottom <= c.top || f.top >= c.bottom,
    intero: botto.left >= f.left && botto.right <= f.right && botto.top >= f.top && botto.bottom <= f.bottom,
    tutti: t.scrollHeight <= t.clientHeight + 1 && [...t.querySelectorAll('tbody tr')].every((x) => x.getBoundingClientRect().bottom <= c.bottom + 1),
    detto: document.querySelector('.sq-esatto').innerText.replace(/\s+/g, ' '),
  }
})
await foto(tv2, 'tv-prezzo-esatto')
esito('il prezzo esatto si festeggia con nome e premio', /PREZZO ESATTO!.*lire/i.test(festa.detto), festa.detto)
esito('il festeggiamento non copre la classifica', festa.scoperta && festa.tutti, JSON.stringify(festa))
esito('il festeggiamento sta tutto nel suo riquadro', festa.intero)
await tel[0].locator('.sq-esatto').waitFor({ state: 'attached', timeout: 10000 })
await foto(tel[0], 'telefono-prezzo-esatto')
await tv2.locator('.sq-esatto').waitFor({ state: 'hidden', timeout: 10000 })
esito('poi il festeggiamento se ne va', await tv2.locator('.sq-contanti img').count() > 0)

// Fuori serie: servono gli estratti, quindi si finge che la TV li abbia.
await tasto(regia, 'Ferma dopo questa').click()
await rpc('squizz_regia', { azione: 'brani', valori: { pronti: true } })
await tasto(regia, /^Hit/).click({ timeout: 25000 }); await tasto(regia, /^Cultura/).click(); esito('cartoni finiti, quindi spenti', await tasto(regia, /^Cartoni/).isDisabled()); await regia.getByRole('button', { name: '5', exact: true }).click(); await tasto(regia, 'Via: 5 di Cultura, Hit').click()
await tel[0].locator('.sq-telefono h2 span:last-child', { hasText: 'extra 1' }).waitFor({ timeout: 25000 })
await foto(regia, 'regia-extra')
esito('fuori serie con le categorie scelte', (await leggi('squizz_stato'))[0].categorie?.join() === 'cultura,hit')
await fine()
