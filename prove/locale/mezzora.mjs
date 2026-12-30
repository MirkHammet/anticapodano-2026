// Un anno ogni mezz'ora sulle pagine vere: TV, regia e mini regia (il telefono di chi ha il ruolo) insieme, col database finto e l'orologio di prova.
// Niente browser: jsdom, come orologio.mjs. Circa due minuti. DIRETTA=si imita anche Realtime.
import { API, apri, errori, esito, falliti, leggi, muto, ospiti, pausa, regiaJs, rpc, testa, tvJs } from './pagine.mjs'

/** La Ruota si disegna su un canvas: jsdom non ne ha, ne basta uno muto. */
const disegna = (p) => { p.w.HTMLCanvasElement.prototype.getContext = () => muto(); return p }
const apriTv = async () => { const p = disegna(apri('tv.html', tvJs, 0)); await p.tocca('Accendi la TV'); return p }
const cambia = (corpo) => fetch(`${API}/serata?id=eq.1`, { method: 'PATCH', headers: testa(), body: JSON.stringify(corpo) })
const alle = (ora) => rpc('orologio_regia', { azione: 'imposta', valori: { quando: `2026-12-31T${ora}` } })
const serata = async () => (await leggi('serata'))[0]
/** L'avviso della TV, senza la barra o la pagina che ci stanno sotto. */
const avviso = (p, anno) => p.testo().includes(`È ora del ${anno}`)
const fascia = (p) => [...p.w.document.querySelectorAll('.regia-coda')].find((e) => /È ora del/.test(e.textContent))
const striscia = (p) => fascia(p)?.textContent ?? ''
/** Un tasto della striscia: "Via al 1989" c'è anche nella scheda Serata, e lì non chiede conferma. */
const premi = async (p, t) => { const b = () => [...(fascia(p)?.querySelectorAll('button') ?? [])].find((x) => x.textContent === t); if (!await p.aspetta(b)) throw new Error(`striscia: manca ${t}`); b().click() }
const annoTv = () => [...tv.w.document.querySelectorAll('.tv-anno')].map((e) => e.textContent.replace(/\D/g, '') || e.querySelector('svg')?.getAttribute('aria-label')?.replace(/\D/g, '')).filter(Boolean)
/** Guarda per un po': vero se non succede mai. */
const mai = async (vero, ms) => { for (const fine = Date.now() + ms; Date.now() < fine; await pausa(40)) if (vero()) return false; return true }

const regia = apri('regia.html', regiaJs, 0), mini = disegna(apri('', ospiti, 0))
let tv = await apriTv()
const festa = { anno: (await serata()).anno, fatti: (await leggi('anni_confermati')).length }
await rpc('prova_regia', { azione: 'accendi' }); await alle('17:59:44')
const voce = () => [...mini.w.document.querySelectorAll('[role="menuitem"], button')].find((b) => /regia/i.test(b.textContent))
/** Il telefono torna al gioco in onda quando parte, e riparte da zero a ogni salto dell'orologio: chi prova riapre la mini regia. Vero se ci sta per un secondo. */
const apriMini = async () => {
  const c = () => mini.w.document.querySelector('.mini-regia')
  for (const fine = Date.now() + 20_000; Date.now() < fine;) {
    if (c()) { if (await mai(() => !c(), 1_000)) return true } else if (voce()) { voce().click(); await pausa(200) } else { mini.tasti('Start')[0]?.click(); await pausa(200) }
  }
  return false
}
const pronti = () => Promise.all([tv, regia].map((p) => p.aspetta(/17:59:|18:00:/))).then(apriMini)
esito('mini regia aperta', await pronti())

// ---------- primo scatto
await tv.aspetta(/17:59:/)
esito('prima delle 18 nessun avviso, e nessun anno in TV', ![tv, regia, mini].some((p) => avviso(p, 1989)) && !annoTv().length)
esito('alle 18: avviso su regia, mini regia e TV', (await Promise.all([tv, regia, mini].map((p) => p.aspetta(() => avviso(p, 1989), 20_000)))).every(Boolean))
esito('ma l\'anno non cambia da solo', (await serata()).anno === null && (await serata()).modulo === 'attesa')
esito('dopo un po\' la TV lo toglie, la regia no', await tv.aspetta(() => !avviso(tv, 1989), 20_000) && avviso(regia, 1989) && avviso(mini, 1989))
tv.chiudi(); tv = await apriTv(); await tv.aspetta(/18:0/)
esito('TV ricaricata: al massimo lo ridice, non si blocca', await tv.aspetta(() => !avviso(tv, 1989), 25_000))

// ---------- coda
await alle('19:00:02')
esito('tre scatti senza conferma: in TV l\'ultimo, e quale si gioca prima', await tv.aspetta(() => avviso(tv, 1991) && /Prima però si gioca il 1989/.test(tv.testo())))
await regia.aspetta(/19:00:/); await pausa(6_500); await apriMini()
esito('la coda si legge in regia e nella mini', (await Promise.all([regia, mini].map((p) => p.aspetta(() => /In coda: 1989, 1990, 1991/.test(striscia(p)))))).every(Boolean))
await premi(regia, 'Via al 1989'); esito('"Via" chiede conferma, intanto niente cambia', await regia.aspetta(() => /Parte il 1989/.test(striscia(regia))) && (await serata()).anno === null)
await premi(regia, 'Sì')
esito('confermato: parte il 1989', await tv.aspetta('Apertura finta') && (await serata()).anno === 1989 && (await leggi('scaletta'))[0].attiva)
await pausa(1_000); await apriMini()
esito('e in coda resta il resto, in ordine', (await Promise.all([regia, mini].map((p) => p.aspetta(() => /In coda: 1990, 1991/.test(striscia(p)))))).every(Boolean))
await premi(mini, 'Via al 1990'); await premi(mini, 'Sì')
esito('dalla mini regia parte il 1990', await tv.aspetta(() => annoTv().includes('1990')) && (await serata()).anno === 1990)
await regia.aspetta(() => /1991/.test(striscia(regia)) && !/1990/.test(striscia(regia))); await premi(regia, 'Dopo')
esito('"Dopo" chiude la striscia, il conto resta sulla scheda Anni', await regia.aspetta(() => !striscia(regia)) && regia.tasti(/^Anni\s*1/).length === 1)

// ---------- mai sopra un gioco: l'ora scatta mentre si gioca, l'avviso arriva dopo
const libera = async (cosa, inizio, vivo, fine, scatto, anno) => {
  await inizio(); await tv.aspetta(vivo, 15_000); await alle(scatto); await tv.aspetta(vivo, 15_000)
  await regia.aspetta(() => avviso(regia, anno))
  // Finché il gioco è vivo l'avviso non c'è: si guardano insieme, a ogni istante.
  const pulita = await mai(() => vivo() && avviso(tv, anno), 6_000)
  esito(`${cosa}: la regia lo sa, la TV non lo copre`, pulita && avviso(regia, anno))
  await fine()
  esito(`${cosa}: finito, l'avviso arriva`, await tv.aspetta(() => avviso(tv, anno), 45_000))
}
const dice = (t) => () => tv.testo().includes(t)
await libera('lotto', async () => { await cambia({ modulo: 'asta' }); await rpc('asta_regia', { azione: 'imposta', valori: { prima_s: 60 } }); await rpc('asta_regia', { azione: 'apri' }) }, dice('Chi offre di più?'),
  () => rpc('asta_regia', { azione: 'ritira' }).then(() => cambia({ modulo: 'classifica' })), '19:30:01', 1992)
await rpc('squizz_regia', { azione: 'tempi', valori: { quante: 1, tempo_s: 10, pausa_s: 5 } })
await libera('domanda', () => rpc('squizz_regia', { azione: 'avvia', valori: { anno: 1991 } }), dice('Domanda di prova'), () => cambia({ modulo: 'classifica' }), '20:00:01', 1993)

// Giro di Ruota: l'ora scatta a ruota ferma, poi si tira la leva con l'avviso già in scena.
await cambia({ modulo: 'rota' }); await rpc('rota_regia', { azione: 'turno', valori: { profilo_id: '00000000-0000-0000-0000-000000000001' } }); await alle('20:30:01')
await tv.aspetta(() => avviso(tv, 1994))
await rpc('rota_regia', { azione: 'gira' })
const gira = () => tv.testo().includes('Gira ') && !tv.testo().includes('Gira ancora')
esito('giro di Ruota: parte e l\'avviso si toglie subito', await tv.aspetta(gira) && await mai(() => gira() && avviso(tv, 1994), 5_000))
esito('giro di Ruota: finito, l\'avviso ritorna', await tv.aspetta(() => !gira() && avviso(tv, 1994), 25_000))

// Ultimo minuto: uno scatto alle 23:59:30.
await cambia({ modulo: 'classifica', anni_da: '2026-12-31T18:29:30+01:00' }); await alle('23:59:20'); await tv.aspetta('ULTIMO MINUTO')
esito('ultimo minuto: niente avviso', await regia.aspetta(() => avviso(regia, 2000), 15_000) && await mai(() => avviso(tv, 2000) || avviso(tv, 1999), 5_000))
esito('e l\'anno in corso si legge anche lì', annoTv().length === 1)

// ---------- spento, e ora di partenza
await cambia({ anni_da: '2026-12-31T18:00:00+01:00', anni_a_tempo: false }); await alle('21:00:02')
await regia.aspetta(/21:00:/); await pausa(6_500)
esito('spento: nessun avviso da nessuna parte', await apriMini() && await mai(() => [tv, regia, mini].some((p) => avviso(p, 1995)), 4_000) && !regia.tasti(/^Anni\s*\d/).length)
await regia.tocca(/^Anni/); await regia.tocca('Acceso'); await regia.aspetta('In coda:')
const scelta = regia.w.document.querySelector('.regia-a-tempo select')
Object.getOwnPropertyDescriptor(regia.w.HTMLSelectElement.prototype, 'value').set.call(scelta, String(21 * 60 + 15)); scelta.dispatchEvent(new regia.w.Event('change', { bubbles: true }))
esito('partenza alle 21:15 scelta in regia: alle 21 la coda è vuota', await regia.aspetta('Nessun anno in coda') && Date.parse((await serata()).anni_da) === Date.parse('2026-12-31T21:15:00+01:00'))

// ---------- l'anno in ogni schermata
await cambia({ anno: 1991 })
for (const m of ['attesa', 'tutorial', 'anni', 'squizz', 'rota', 'asta', 'fotten', 'missioni', 'tombola', 'classifica']) {
  await cambia({ modulo: m }); const [{ anno }] = await leggi('serata?select=anno')
  await pausa(1_000); esito(`anno in TV: ${m}`, await tv.aspetta(() => annoTv().includes(String(anno))), annoTv().join())
}
await cambia({ annuncio: 'A TAVOLA!', annuncio_scade_il: new Date(Date.now() + (await serata()).ora_scarto_ms + 20_000).toISOString() })
esito('anno in TV: annuncio', await tv.aspetta('A TAVOLA!') && !!tv.w.document.querySelector('.tv-annuncio .tv-anno'))

await rpc('prova_regia', { azione: 'spegni' })
esito('spento il test tornano gli anni della festa', (await serata()).anno === festa.anno && (await leggi('anni_confermati')).length === festa.fatti && await tv.aspetta(() => annoTv().join() === String(festa.anno ?? '')), JSON.stringify(festa))
esito('nessun errore in pagina', errori.length === 0, [...new Set(errori)].slice(0, 4).join(' | '))
process.exit(falliti ? 1 : 0)
