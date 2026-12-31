// Tombola segreta in locale: TV, tablet, tre telefoni piccoli e uno che arriva tardi. Gli eventi provocabili finiscono in "P": coperti, non devono vedersi.
import { apri, cambia, daStart, esito, fine, foto, gettone, leggi, manda, rpc, scheda, tasto } from './attrezzi.mjs'

const API = `http://localhost:${process.env.PORTA_API ?? 3111}`
/** Quello che il server dà a una persona. */
const vedi = async (chi = 0, cosa = 'tombola_vedi') => (await fetch(`${API}/rpc/${cosa}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${gettone(`00000000-0000-0000-0000-00000000000${chi}`)}` }, body: '{}' })).json()
const punti = async (n) => (await leggi(`punti?gioco=eq.tombola&profilo_id=eq.00000000-0000-0000-0000-00000000000${n}`)).reduce((s, x) => s + x.punti, 0)
const regia = await apri('regia.html', 0, { width: 1280, height: 720 })
const tv = await apri('tv.html', 0, { width: 1280, height: 720 })
await tasto(tv, 'Accendi la TV').click()
const tel = await Promise.all([1, 2, 3].map((n) => apri('', n, { width: 360, height: 560 })))
const [uno, due] = tel
/** Niente tagliato o fuori: né la finestra né ciò che c'è dentro, tranne gli elenchi che scorrono. */
const intero = (p, dove) => p.locator(dove).first().evaluate((e) => {
  const s = document.documentElement
  return [e, ...e.querySelectorAll('*')].filter((x) => !x.closest('svg, .scorre') && x.getClientRects().length).every((x) => {
    const r = x.getBoundingClientRect()
    return r.right <= s.clientWidth + 1 && r.bottom <= s.clientHeight + 1 && (getComputedStyle(x).overflowY === 'visible' || x.scrollHeight <= x.clientHeight + 1)
  })
})

// ---------- prima della consegna
await uno.getByRole('button', { name: 'La mia tombola' }).waitFor({ timeout: 15000 }); await uno.waitForTimeout(500)
await foto(uno, 'tom-desktop')
esito('il Desktop sta in 360x560 con cinque icone', await intero(uno, '.casa'))
await tasto(uno, 'Start').click(); await foto(uno, 'tom-start')
esito('anche il menu Start', await intero(uno, '.start'))
await uno.getByRole('menuitem', { name: 'La mia tombola' }).click()
await uno.getByText('La tua cartella non è ancora arrivata').waitFor({ timeout: 8000 }); await foto(uno, 'tom-prima')
await scheda(regia, 'Tombola'); await regia.getByText('telefoni pronti').waitFor({ timeout: 12000 })
await foto(regia, 'tom-regia-consegna')
// 60 px in meno: quanto prende la striscia dei gacha.
await regia.setViewportSize({ width: 1280, height: 660 })
esito('regia: la consegna sta nello schermo, anche con la striscia dei gacha', await intero(regia, '.regia-finestra')); await regia.setViewportSize({ width: 1280, height: 720 })

// ---------- consegna
await tasto(regia, /^Consegna le cartelle/).click()
await tv.getByText('Consegna delle cartelle').waitFor({ timeout: 10000 }); await tv.waitForTimeout(2500); await foto(tv, 'tom-tv-consegna')
esito('TV: la consegna sta nello schermo', await intero(tv, '.w98-tv'))
await Promise.all(tel.map((p) => p.locator('.to-cartella > div').nth(14).waitFor({ timeout: 12000 })))
const coperte = await Promise.all(tel.map((p) => p.locator('.to-cartella .coperta').count()))
esito('quindici caselle, sei coperte per tutti', coperte.every((n) => n === 6), coperte.join())
esito('il testo delle coperte non è nemmeno nascosto in pagina', (await Promise.all([...tel, tv].map((p) => p.content()))).every((x) => !/Evento finto \d+[^<]* P</.test(x)))
esito('la cartella sta in 360x560', (await Promise.all(tel.map((p) => intero(p, '.telefono')))).every(Boolean))
await foto(uno, 'tom-cartella')

// ---------- segnalazioni
const mia = async (n = 1) => (await vedi(n)).cartella.caselle
const caselle = await mia()
const elenco = await vedi(0, 'tombola_elenco')
const numero = (testo) => elenco.find((e) => e.testo === testo).id
// Due scoperte della stessa fila: insieme fanno ambo.
const fila = [0, 1, 2].map((f) => caselle.slice(f * 5, f * 5 + 5).filter((c) => c.testo)).sort((a, b) => b.length - a.length)[0]
const segnala = async (p, testo) => {
  await p.getByPlaceholder('Cerca una parola').fill(testo)
  await p.locator('.to-elenco .scorre').getByRole('button', { name: testo, exact: true }).click()
}
const casella = (p, testo) => p.locator('.to-cartella > div').filter({ has: p.getByText(testo, { exact: true }) })
const conferma = uno.getByRole('dialog', { name: 'Segnala' })
await casella(uno, fila[0].testo).click(); await foto(uno, 'tom-conferma')
esito('toccando una scoperta si chiede conferma', await conferma.count() === 1 && await intero(uno, '.to-sopra'))
await tasto(uno, 'No').click()
esito('col no non parte niente', await conferma.count() === 0 && (await vedi(1)).segnalazioni.length === 0)
await casella(uno, fila[0].testo).click(); await tasto(uno, 'Sì').click()
await uno.locator('.to-cartella .attesa', { hasText: fila[0].testo }).waitFor({ timeout: 8000 }); await foto(uno, 'tom-attesa')
await uno.locator('.to-cartella .coperta').first().click(); await uno.locator('.to-elenco .scorre button').first().waitFor({ timeout: 8000 }); await foto(uno, 'tom-elenco')
const voci = await uno.locator('.to-elenco .scorre button').allTextContents()
esito('toccando una coperta si apre l\'elenco, senza le scoperte della cartella', !caselle.some((c) => c.testo && voci.includes(c.testo)))
esito('l\'elenco ha solo gli eventi coperti', voci.length > 0 && voci.every((t) => t.endsWith(' P')), String(voci.length))
await tasto(uno, 'Torna alla cartella').click()
const diDue = await mia(2)
const altro = elenco.find((e) => ![...caselle, ...diDue].some((c) => c.testo === e.testo) && e.testo.endsWith(' P')).testo
if (!await due.locator('.to-cartella').count()) await daStart(due, 'La mia tombola')
await tasto(due, 'È successo qualcosa!').click(); await segnala(due, altro); await tasto(due, 'Sì').click()
await regia.getByText('Da confermare: 2').waitFor({ timeout: 12000 }); await foto(regia, 'tom-regia-conferma')
esito('le segnalazioni aspettano la regia', (await vedi()).chiamate.length === 0 && await intero(regia, '.regia-finestra'))
await regia.locator('.to-conferme li', { hasText: altro }).getByRole('button', { name: 'No' }).click()
await due.getByText('La regia dice di no').waitFor({ timeout: 12000 }); await foto(due, 'tom-no')
await tasto(due, 'OK').click(); await due.getByText('La regia dice di no').waitFor({ state: 'detached', timeout: 8000 })
esito('chi segnala legge il no', true)
await regia.locator('.to-conferme').getByRole('button', { name: 'Conferma' }).click()
await tv.locator('.to-annuncio', { hasText: fila[0].testo }).waitFor({ timeout: 25000 }); await foto(tv, 'tom-tv-annuncio')
esito('la TV annuncia chi ha segnalato', await tv.getByText('segnalata da P1').isVisible() && await intero(tv, '.to-annuncio'))
await uno.locator('.to-cartella .segnata', { hasText: fila[0].testo }).waitFor({ timeout: 10000 })

// ---------- chiama la regia: premio
await regia.getByPlaceholder('Cerca una parola').fill(fila[1].testo)
await regia.locator('.regia-colonna .scorre li', { hasText: fila[1].testo }).getByRole('button', { name: 'È successo' }).first().click(); await foto(regia, 'tom-regia-chiama')
await tasto(regia, 'Sì').click()
await tv.locator('.to-annuncio', { hasText: fila[1].testo }).waitFor({ timeout: 25000 })
await uno.getByText('AMBO!').waitFor({ timeout: 12000 }); await foto(uno, 'tom-premio')
esito('il premio si vede sul telefono', await intero(uno, '.to-sopra'))
await tasto(uno, 'OK').click()
await tv.locator('.to-premio', { hasText: 'AMBO!' }).waitFor({ timeout: 15000 }); await tv.waitForTimeout(300); await foto(tv, 'tom-tv-premio')
esito('prima l\'evento, poi il premio in TV', await tv.locator('.to-annuncio').count() === 0 && await intero(tv, '.palco.sopra'))
esito('ambo: lire sì, punti e gacha no', await punti(1) === 0 && (await leggi('lire?riferimento=like.tombola*')).length > 0 && (await leggi('palline?gioco=eq.tombola')).length === 0)
await rpc('tombola_regia', { azione: 'chiama', valori: { evento: numero(fila[2].testo) } })
await uno.getByText('TERNO!').waitFor({ timeout: 12000 }); await foto(uno, 'tom-terno')
esito('col primo terno arriva il gacha', await punti(1) === 0 && await intero(uno, '.to-sopra') && await uno.locator('.to-sopra', { hasText: 'un gacha' }).count() === 1)
await tasto(uno, 'OK').click(); await regia.locator('.regia-coda', { hasText: 'Terno alla tombola segreta' }).waitFor({ timeout: 12000 })
await tv.locator('.to-premio', { hasText: 'TERNO!' }).waitFor({ timeout: 25000 })

// ---------- casella coperta, da un'altra pagina
await daStart(uno, 'Desktop')
let scoperta = null
for (const e of elenco.filter((x) => x.testo.endsWith(' P') && x.testo !== altro)) {
  await rpc('tombola_regia', { azione: 'chiama', valori: { evento: e.id } })
  scoperta = (await mia()).find((c) => c.coperta && c.chiamata)
  if (scoperta) break
}
await uno.locator('.chiamata', { hasText: 'Tombola:' }).waitFor({ timeout: 12000 }); await foto(uno, 'tom-striscia')
esito('la striscia avvisa chi guarda altro', await intero(uno, '.telefono'))
await uno.locator('.chiamata').click()
await uno.locator('.to-sopra', { hasText: scoperta.testo }).waitFor({ timeout: 8000 }); await foto(uno, 'tom-scoperta')
await tasto(uno, 'OK').click(); await uno.locator('.to-cartella .nuova', { hasText: scoperta.testo }).waitFor({ timeout: 5000 })
esito('la casella coperta si scopre quando succede', await intero(uno, '.telefono'))

// ---------- mai sopra ciò che non si copre
await manda(regia, 'L\'anno in TV'); await tv.locator('.to-annuncio, .to-premio').waitFor({ state: 'detached', timeout: 15000 })
await rpc('tombola_regia', { azione: 'chiama', valori: { evento: numero(altro) } })
await tv.waitForTimeout(4000)
esito('la TV aspetta se c\'è altro in corso', await tv.locator('.to-annuncio, .to-premio').count() === 0)
await manda(regia, 'Tombola'); await tv.locator('.to-annuncio, .to-premio').first().waitFor({ timeout: 12000 })
esito('e poi lo dice', true)

// ---------- annullo
await scheda(regia, 'Tombola')
const riga = regia.locator('.to-chiamata', { hasText: fila[1].testo })
await riga.getByRole('button', { name: 'Annulla' }).click(); await foto(regia, 'tom-regia-annullo')
esito('l\'annullo dice cosa toglie', await regia.locator('.to-chiamata .conferma', { hasText: 'l\'ambo a' }).count() === 1 && await intero(regia, '.regia-finestra'))
await tasto(regia, 'Sì').click(); await uno.locator('.to-cartella .scoperta', { hasText: fila[1].testo }).waitFor({ timeout: 12000 })
const dopo = await vedi()
esito('segni e lire si ricontano', (await leggi('lire?riferimento=like.tombola*')).length === dopo.premi.length && !dopo.premi.some((p) => p.chi.endsWith('1') && p.livello === 2))
await rpc('tombola_regia', { azione: 'chiama', valori: { evento: numero(fila[1].testo) } })

// ---------- chi arriva tardi, e la regia tascabile
const [tardi, tasca] = await Promise.all([apri('', 4, { width: 360, height: 560 }), apri('', 0, { width: 360, height: 640 })])
await daStart(tardi, 'La mia tombola'); await tardi.locator('.to-cartella > div').nth(14).waitFor({ timeout: 15000 })
esito('chi arriva tardi ha la sua, senza finestre', await tardi.locator('.to-sopra').count() === 0)
const chiamati = (await vedi()).chiamate.map((c) => c.evento)
const ultimo = (await vedi(0, 'tombola_elenco')).find((e) => e.testo.endsWith(' P') && !chiamati.includes(e.id) && ![...fila.slice(0, 3).map((c) => c.testo), altro].includes(e.testo))
await rpc('tombola_azione', { azione: 'segnala', valori: { evento: ultimo.id } }, 4)
await daStart(tasca, 'Regia'); await tasca.getByText('Tombola, da confermare: 1').waitFor({ timeout: 15000 }); await foto(tasca, 'tom-tasca')
await daStart(tasca, 'La mia tombola'); await tasto(tasca, 'È successo qualcosa!').click(); await tasca.locator('.to-elenco .scorre button').first().waitFor({ timeout: 8000 })
esito('chi tiene la regia non trova tra le sue le segnalazioni degli altri', await tasca.locator('.to-mie').count() === 0); await daStart(tasca, 'Regia')
await tasca.locator('.to-conferme').getByRole('button', { name: 'Conferma' }).click(); await tasca.getByText('Tombola, da confermare').waitFor({ state: 'detached', timeout: 10000 })
esito('si conferma anche dal telefono della regia', (await vedi()).chiamate.some((c) => c.evento === ultimo.id))

// ---------- premi, regole, riepiloghi
await tasto(regia, 'Premi e regole').click(); await tasto(regia, 'Azzera tutto').click(); await foto(regia, 'tom-regia-azzera')
esito('anche la domanda prima di azzerare', await intero(regia, '.regia-finestra')); await tasto(regia, 'No').click(); await regia.waitForTimeout(400); await foto(regia, 'tom-regia-premi')
esito('premi e regole stanno nello schermo', await intero(regia, '.regia-finestra'))
const primaLire = (await vedi()).stato.lire
await regia.getByLabel('Lire: Ambo').selectOption('40000'); await regia.waitForTimeout(800)
const ambi = (await leggi('lire?riferimento=like.tombola*')).filter((x) => x.riferimento.endsWith(':1'))
esito('le lire cambiate valgono anche per chi ha già vinto', ambi.length > 0 && ambi.every((x) => x.lire === (x.motivo.endsWith('consolazione') ? 20000 : 40000)))
await rpc('tombola_regia', { azione: 'imposta', valori: { lire: primaLire } })
// Le notizie in coda sono viste: il resto riguarda le pagine.
const notizie = async (fino = 5) => { const t = await vedi(); return t.chiamate.map((c) => `c${c.id}`).concat(t.premi.filter((p) => p.livello <= fino).map((p) => `p${p.chiamata}-${p.livello}`)) }
await tv.evaluate((c) => localStorage.setItem('tv-tombola-viste', JSON.stringify(c)), await notizie())
await tv.reload(); await tasto(tv, 'Accendi la TV').click()
await tv.getByText('TOMBOLA SEGRETA').waitFor({ timeout: 40000 }); await foto(tv, 'tom-tv-riepilogo')
await tv.getByText('EVENTI SUCCESSI').waitFor({ timeout: 20000 }); await foto(tv, 'tom-tv-successi')
esito('in onda si alternano chi manca e cosa è successo', true)
await manda(regia, 'Classifica'); await tv.getByText('TOMBOLA SEGRETA').waitFor({ timeout: 70000 }); await foto(tv, 'tom-tv-classifica')
esito('il riepilogo è anche una pagina della classifica', true)

// ---------- tombola solo a cartella piena, anche vicino alla mezzanotte
await cambia('serata?id=eq.1', { mezzanotte: new Date(Date.now() + 10 * 60_000).toISOString() })
await tv.waitForTimeout(8000)
const aperta = await vedi()
esito('a 10 minuti dalla mezzanotte non si chiude e non regala la tombola', !aperta.partita.chiusa_il && !aperta.premi.some((p) => p.livello === 5))
await cambia('serata?id=eq.1', { mezzanotte: new Date(Date.now() + 5 * 3600_000).toISOString() })
// Succede tutto: ognuno riempie la sua. In TV restano solo le tombole.
for (const e of elenco) if (!(await vedi()).chiamate.some((c) => c.evento === e.id)) await rpc('tombola_regia', { azione: 'chiama', valori: { evento: e.id } })
const piena = await vedi()
const [prime, seconde] = [true, false].map((si) => piena.premi.filter((p) => p.livello === 5 && p.primo === si))
const premiDi = piena.segni.map((s) => piena.premi.filter((p) => p.chi === s.chi).length)
esito('dopo il primo ogni premio vale metà, una volta per livello', premiDi.every((n) => n === 5) && (await leggi('punti?gioco=eq.tombola')).length === 0 && (await leggi('lire?riferimento=like.tombola*')).every((x) => x.lire === primaLire[Number(x.riferimento.slice(-1)) - 1] / (x.motivo.endsWith('consolazione') ? 2 : 1)))
esito('tombola a chi riempie per primo, consolazione agli altri', prime.length > 0 && prime.length + seconde.length === piena.segni.length && piena.segni.every((s) => s.segnate === 15))
esito('un gacha a ogni cartella', piena.premi.filter((p) => p.gacha).length === piena.segni.length && (await leggi('palline?gioco=eq.tombola')).length === piena.segni.length)
await tv.evaluate((c) => localStorage.setItem('tv-tombola-viste', JSON.stringify(c)), await notizie(4)); await tv.reload(); await tasto(tv, 'Accendi la TV').click()
await tv.locator('.to-premio', { hasText: 'TOMBOLA!' }).waitFor({ timeout: 40000 }); await tv.waitForTimeout(300); await foto(tv, 'tom-tv-tombola')
esito('la TV dà la tombola al primo', await tv.locator('.to-piede', { hasText: `${primaLire[4].toLocaleString('it-IT')} lire` }).count() === 1 && await intero(tv, '.palco.sopra'))
await tv.locator('.to-premio').waitFor({ state: 'detached', timeout: 20000 }); await tv.waitForTimeout(3000)
esito('le consolazioni non passano in TV', seconde.length > 0 && await tv.locator('.to-premio, .to-annuncio').count() === 0)
await daStart(tardi, 'La mia tombola'); await tardi.waitForTimeout(1000)
let consolato = false
for (let i = 0; i < 12 && await tardi.locator('.to-sopra').count(); i++) { await foto(tardi, `tom-tardi-${i}`); esito('ogni avviso sta nel telefono', await intero(tardi, '.to-sopra')); consolato ||= await tardi.locator('.to-sopra', { hasText: 'premio di consolazione' }).count() > 0; await (i % 2 ? tardi.getByRole('dialog').getByRole('button', { name: 'Chiudi' }) : tasto(tardi, 'OK')).click(); await tardi.waitForTimeout(300) }
esito('il telefono dice che è una consolazione', consolato || !seconde.some((p) => p.chi.endsWith('4')))
await scheda(regia, 'Tombola'); if (await tasto(regia, 'Premi e regole').count()) await tasto(regia, 'Premi e regole').click(); await foto(regia, 'tom-regia-premi-pieni')
esito('regia: premi pieni, tutto nello schermo', await intero(regia, '.regia-finestra'))
await tasto(regia, 'Chiudi adesso').click(); await tasto(regia, 'Sì').click()
await tardi.getByText('Tombola finita').waitFor({ timeout: 15000 }); await foto(tardi, 'tom-finita')
await foto(regia, 'tom-regia-finita')
await fine()
