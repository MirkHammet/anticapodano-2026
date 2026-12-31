// Impaginazione della regia: ogni scheda, nelle misure vere del Galaxy Tab S10 FE (988x617 a tutto schermo, 988x582 con la barra di stato) e in 1280x720.
// Nessun testo esce dal suo tasto, niente si sovrappone, i tasti restano grandi, scorrono solo gli elenchi.
import { apri, esito, fine, foto, leggi, rpc, scheda, tasto } from './attrezzi.mjs'

const MISURE = [[988, 582], [1280, 720]]
const regia = await apri('regia.html', 0, { width: 988, height: 582 })
regia.setDefaultTimeout(8000)
const tel = await Promise.all([1, 2].map((n) => apri('', n, { width: 360, height: 560 })))
const persone = await leggi('profili?select=id,nome&order=nome')

/** I difetti di ciò che si vede adesso. Chi scorre si guarda per quello che mostra. */
const difetti = () => regia.evaluate(() => {
  const fuori = [], vista = document.documentElement
  const nome = (e) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)}"`
  const visibile = (e) => e.getClientRects().length && e.checkVisibility({ visibilityProperty: true })
  /** La parte che si vede davvero, tolto ciò che gli elenchi nascondono. */
  const vede = (e) => {
    let { left, top, right, bottom } = e.getBoundingClientRect()
    for (let p = e.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p)
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
      const r = p.getBoundingClientRect()
      left = Math.max(left, r.left); top = Math.max(top, r.top); right = Math.min(right, r.right); bottom = Math.min(bottom, r.bottom)
    }
    return { left, top, right, bottom, vuota: right - left < 2 || bottom - top < 2 }
  }
  if (vista.scrollWidth > innerWidth + 1 || vista.scrollHeight > innerHeight + 1) fuori.push(`pagina ${vista.scrollWidth}x${vista.scrollHeight}`)
  const corpo = document.querySelector('.regia-finestra .w98-corpo')
  if (corpo.scrollHeight > corpo.clientHeight + 1 || corpo.scrollWidth > corpo.clientWidth + 1) fuori.push(`finestra: ${corpo.scrollWidth}x${corpo.scrollHeight} in ${corpo.clientWidth}x${corpo.clientHeight}`)
  const tasti = [...document.querySelectorAll('.regia-tavolo :is(button, summary, select, input:not([type="file"]), label.spunta)')].filter(visibile)
  for (const e of tasti) {
    const r = e.getBoundingClientRect()
    if (vede(e).vuota) continue
    if (e.matches('button, summary') && !e.closest('.w98-titolo, .w98-comandi') && !e.classList.contains('regia-aiuto') && r.height < (e.closest('.regia-schede') ? 33 : 37.5)) fuori.push(`basso ${Math.round(r.height)}: ${nome(e)}`)
    if (e.matches('select, input')) { if (r.width < (e.type === 'checkbox' ? 28 : 60)) fuori.push(`stretto ${Math.round(r.width)}: ${nome(e)}`); continue }
    const testo = document.createRange()
    testo.selectNodeContents(e)
    for (const t of testo.getClientRects()) if (t.width > 1 && (t.right > r.right + 1 || t.left < r.left - 1 || t.bottom > r.bottom + 3 || t.top < r.top - 3) && !e.querySelector('input, select')) { fuori.push(`testo fuori: ${nome(e)}`); break }
  }
  // Un tasto non copre un altro tasto, un testo o un titolo.
  const cose = [...tasti, ...document.querySelectorAll('.regia-scheda :is(h3, p, li > span, li > b)')].filter((e) => visibile(e) && !e.closest('.regia-menu'))
  for (const [i, a] of cose.entries()) for (const b of cose.slice(i + 1)) {
    if (a.contains(b) || b.contains(a)) continue
    const x = vede(a), y = vede(b)
    if (x.vuota || y.vuota) continue
    if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 3 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3) fuori.push(`sovrapposti: ${nome(a)} e ${nome(b)}`)
  }
  return fuori
})
const guarda = async (nome) => {
  for (const [width, height] of MISURE) {
    await regia.setViewportSize({ width, height })
    await regia.waitForTimeout(150)
    const d = await difetti()
    esito(`${nome}, ${width}x${height}`, !d.length, d.slice(0, 6).join(' | '))
    await foto(regia, `regia-${nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${width}`)
  }
  await regia.setViewportSize({ width: 988, height: 582 })
}

// ---------- appena accesa, con le spiegazioni aperte
await scheda(regia, 'Serata'); await regia.locator('.regia-passi').waitFor({ timeout: 15000 })
await guarda('Serata')
for (const [t, nome] of [['Suoni della TV', 'suoni'], [/^Sottofondo/, 'sottofondo']]) {
  const b = tasto(regia.locator('.regia-barra'), t).first()
  await b.click(); await regia.locator('.regia-menu').waitFor(); await guarda(`Barra ${nome}`); await b.click()
}
for (const s of ['Tutorial', 'Anni', 'Squizz', 'Missioni', 'Tombola', 'Asta', 'Ruota', 'Fotten', 'Gacha', 'Punti', 'Musica', 'Annunci', 'Facce', 'Salute']) {
  await scheda(regia, s); await regia.locator('.regia-scheda > *').first().waitFor(); await regia.waitForTimeout(600)
  await guarda(s)
}
// Il medico dello Squizz sta dentro Salute.
await tasto(regia, /^Medico dello Squizz/).click(); await tasto(regia, 'Visita adesso').waitFor(); await guarda('Medico')
for (const t of [/^Acceso$/, /^Rilettura fitta/, /^Più tempo per leggere/, 'Visita adesso']) { await tasto(regia, t).click(); await regia.waitForTimeout(700) }
await guarda('Medico acceso')
await rpc('diagnosi_regia', { azione: 'spegni' }); await rpc('diagnosi_regia', { azione: 'togli', valori: {} }).catch(() => undefined)
await tasto(regia, 'Torna a Salute').click()

// ---------- a serata piena: un gacha in coda tiene la striscia su ogni scheda
await rpc('gacha_regia', { azione: 'dai', valori: { chi: persone.map((p) => p.id), motivo: 'Un motivo piuttosto lungo, come capita davvero', richiesta: 'uno' } })
await rpc('gacha_regia', { azione: 'subito', valori: { gioco: 'rota', attivo: false } })
await rpc('fotten_regia', { azione: 'calendario', valori: { chi: persone.map((p) => p.id), a_testa: 3 } })
const [incontro] = await leggi('fotten_incontri?order=id&limit=1')
await rpc('fotten_regia', { azione: 'risultato', valori: { id: incontro.id, vincitore: incontro.a } }).catch((e) => console.log('fotten:', e.message))
await rpc('tombola_regia', { azione: 'consegna' }).catch((e) => console.log('tombola:', e.message))
const eventi = await (async () => { const t = await leggi('rpc/tombola_elenco'); return Array.isArray(t) ? t : [] })()
for (const e of eventi.slice(0, 6)) await rpc('tombola_regia', { azione: 'chiama', valori: { evento: e.id } }).catch(() => undefined)
await rpc('scaletta_regia', { azione: 'via', valori: { anno: 1991 } }).catch(() => undefined)
await rpc('scaletta_regia', { azione: 'da_sola', valori: { si: false } }).catch(() => undefined)
await regia.locator('.regia-coda').waitFor({ timeout: 15000 })
console.log('in coda:', (await leggi('palline?consegnata_il=is.null&select=id')).length)
await scheda(regia, 'Serata'); await regia.waitForTimeout(600)
await guarda('Serata piena')
for (const s of ['Anni', 'Squizz', 'Missioni', 'Tombola', 'Asta', 'Ruota', 'Fotten', 'Gacha', 'Punti', 'Musica', 'Annunci', 'Facce']) {
  await scheda(regia, s); await regia.waitForTimeout(600)
  await guarda(`${s} piena`)
}

// ---------- coi giochi in corso
await rpc('missioni_regia', { azione: 'avvia' }).catch(() => undefined)
await scheda(regia, 'Missioni'); await regia.waitForTimeout(800); await guarda('Missioni in corso')
await scheda(regia, 'Asta'); await tasto(regia, 'Apri il primo lotto').click(); await regia.waitForTimeout(800); await guarda('Asta in corso')
await rpc('squizz_regia', { azione: 'avvia', valori: { anno: 1991 } })
await scheda(regia, 'Squizz'); await tasto(regia, 'Ferma dopo questa').waitFor(); await guarda('Squizz in corso')

// ---------- le pagine dentro le schede
await scheda(regia, 'Gacha'); await tasto(regia, 'Rimasti').click(); await regia.locator('.ga-resti h4').first().waitFor()
await guarda('Rimasti')
await regia.setViewportSize({ width: 988, height: 582 })
const serie = (await leggi('gadget_serie?select=id')).length
const titoli = await regia.locator('.ga-resti h4').evaluateAll((v) => { const c = document.querySelector('.ga-resti').getBoundingClientRect(); return v.filter((h) => { const r = h.getBoundingClientRect(); return r.top >= c.top - 1 && r.bottom <= c.bottom + 1 && r.right <= c.right + 1 }).length })
esito('Rimasti: ogni serie si vede senza scorrere', titoli >= serie, `${titoli} di ${serie}`)
await scheda(regia, 'Gacha'); await tasto(regia, 'Torna ai gacha').click().catch(() => undefined)
await tasto(regia, /^Impostazioni/).click(); await guarda('Gacha impostazioni')
await scheda(regia, 'Musica'); await regia.getByText(/^Impostazioni playlist/).click(); await guarda('Musica playlist')
await scheda(regia, 'Missioni'); await tasto(regia, /Storico e prezzi/).click(); await guarda('Missioni storico')
await scheda(regia, 'Fotten')
for (const t of ['Impostazioni', 'Chi gioca e calendario']) { await tasto(regia, t).click(); await regia.waitForTimeout(300); await guarda(`Fotten ${t}`); await scheda(regia, 'Punti'); await scheda(regia, 'Fotten') }
await scheda(regia, 'Tombola'); await tasto(regia, 'Premi e regole').click(); await guarda('Tombola premi')
await scheda(regia, 'Punti'); await regia.locator('.gruppo').getByRole('button', { name: 'Lire', exact: true }).click(); await guarda('Punti lire')

// ---------- modalità test: l'orologio di prova si apre dall'ora nella barra
await rpc('prova_regia', { azione: 'accendi' }); await regia.locator('.in-prova').waitFor({ timeout: 15000 })
await scheda(regia, 'Facce'); await tasto(regia, 'Spegni il test').waitFor(); await guarda('Facce in prova')
await rpc('gacha_regia', { azione: 'dai', valori: { chi: [persone[0].id], motivo: 'Un motivo piuttosto lungo, come capita davvero', richiesta: 'prova' } })
await scheda(regia, 'Orologio di prova'); await regia.locator('.regia-salti').waitFor(); await guarda('Orologio')
await tasto(regia, /^Promemoria 1 h\d/).click(); await regia.getByText('Ora simulata').waitFor(); await guarda('Orologio simulato')
await rpc('prova_regia', { azione: 'spegni' })
await Promise.all(tel.map((p) => p.close()))
await fine()
