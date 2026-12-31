// La pagina del medico in regia, il modello sul Mac (finto) e l'interruttore sul telefono di un invitato. Pagine vere in jsdom, circa un minuto.
import { apriTutto, arrivo, domandeAlModello, fine, finche, modelloFinto, pagine, rispondono, stato } from './medico-attrezzi.mjs'
const { API, chi, diretta, esito, leggi, regiaJs, rpc, testa } = pagine

modelloFinto()
const tutto = await apriTutto([1, 2, 3]), { regia, tel } = tutto
const premuto = (t) => regia.tasti(t)[0]?.getAttribute('aria-pressed') === 'true'
await regia.tocca(/^Salute/); await regia.tocca(/^Medico dello Squizz/); await regia.tocca('Acceso')
esito('la regia accende il registro per tutti', await regia.aspetta(() => premuto('Acceso')) && (await stato()).acceso)
esito('e vede il modello sul Mac', await regia.aspetta('Sul Mac risponde modello-finto', 20_000))

diretta.ritardo = 6_000
await rpc('squizz_regia', { azione: 'tempi', valori: { quante: 25, tempo_s: 5, pausa_s: 5 } })
await rpc('squizz_regia', { azione: 'avvia', valori: { anno: 1994 } })
for (const n of [1, 2, 3]) { await arrivo(tutto, n); await rispondono(tutto) }
esito('la regia legge la causa senza chiederla', await regia.aspetta('Avvisi in diretta', 30_000) && /arrivano tardi/.test(regia.testo()))
esito('durante lo Squizz il modello non disturba il Mac', domandeAlModello.length === 0, String(domandeAlModello.length))
await regia.tocca('Visita adesso')
esito('chiesto dalla regia, il modello risponde anche a gioco in corso', await regia.aspetta('modello-finto dice:', 25_000))
esito('al posto delle sigle ci sono i nomi', /per esempio a [PG]\d/.test(regia.testo()) && !/a T1\./.test(regia.testo()))
esito('al modello vanno solo sigle e numeri', domandeAlModello.length > 0 && !/00000000-|finta|Quella/.test(domandeAlModello.join()))
esito('in regia mai il contenuto di una domanda', !/finta|Quella/.test(regia.testo()))
await regia.tocca(/Copia il messaggio per easy-ade/)
const messaggio = () => regia.w.document.querySelector('.medico-testo')?.value ?? ''
esito('il messaggio per easy-ade è pronto, senza profili né contenuti', await regia.aspetta(() => /lavoro Anticapodano/.test(messaggio())) && !/00000000-|finta|Quella/.test(messaggio()))
await rpc('squizz_regia', { azione: 'ferma' }); diretta.ritardo = 0

const leggero = (p) => p.w.document.documentElement.classList.contains('leggero')
await regia.tocca(/^Più tempo per leggere/)
esito('più tempo per leggere: 4 secondi', await regia.aspetta('Più tempo per leggere: 4,0 s') && (await leggi('squizz_stato'))[0].lettura_s === 4)
await regia.tocca(/^Schermi leggeri/)
esito('schermi leggeri: arriva ai telefoni', (await Promise.all(tel.map((p) => p.aspetta(() => leggero(p), 10_000)))).every(Boolean))
for (const t of [/^Più tempo per leggere/, /^Schermi leggeri/, /^Rilettura fitta/]) { await regia.tocca(t); await regia.aspetta(() => !premuto(t)) }
esito('tolti, tutto torna com\'era', await finche(async () => !Object.keys((await stato()).rimedi).some((k) => k !== 'ricollega') && (await leggi('squizz_stato'))[0].lettura_s === 2.5) && (await Promise.all(tel.map((p) => p.aspetta(() => !leggero(p))))).every(Boolean))
await regia.tocca('Spento'); esito('la regia lo spegne', await regia.aspetta(() => premuto('Spento')) && !(await stato()).acceso)

await fetch(`${API}/serata?id=eq.1`, { method: 'PATCH', headers: testa(), body: JSON.stringify({ modulo: 'attesa' }) })
await tel[2].aspetta(() => !tel[2].w.document.querySelector('.sq-telefono')); await tel[2].tocca('Start')
const voce = () => tel[2].w.document.querySelector('[role="menuitemcheckbox"]')
await tel[2].aspetta(voce); voce().click()
esito('un invitato lo accende solo per sé', await tel[2].aspetta(() => voce()?.getAttribute('aria-checked') === 'true') && (await stato()).persone.join() === chi(3) && !(await stato()).acceso)
esito('e la regia vede chi è', await regia.aspetta(/Acceso solo da/))
await tel[2].aspetta(() => !voce().disabled); voce().click()
esito('e lo spegne da lì', await tel[2].aspetta(() => voce()?.getAttribute('aria-checked') === 'false') && !(await stato()).persone.length)
fine()
