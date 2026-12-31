// Dieci telefoni, TV e regia sulle pagine vere (jsdom), con la diretta che a un certo punto arriva in ritardo di sei secondi: le domande devono arrivare lo stesso,
// e il medico accorgersene da solo. Circa un minuto e mezzo.
import { apriTutto, arrivo, fine, finche, inTv, pagine, righe, rispondono, stato, ultimoRound } from './medico-attrezzi.mjs'
const { diretta, esito, leggi, pausa, rpc } = pagine

const tutto = await apriTutto([1, 2, 3, 4, 5, 11, 12, 13, 14, 15]), { tv, tel } = tutto
await rpc('diagnosi_regia', { azione: 'accendi' })
await rpc('squizz_regia', { azione: 'tempi', valori: { quante: 25, tempo_s: 10, pausa_s: 5 } })
await rpc('squizz_regia', { azione: 'avvia', valori: { anno: 1994 } })
const sana = Math.max(...await arrivo(tutto, 1)); await rispondono(tutto)
esito('diretta sana: la domanda arriva subito a dieci telefoni', sana < 1_200, `${sana} ms`)

diretta.ritardo = 6_000
const lente = []
let terza = 0
for (const n of [2, 3, 4]) { lente.push(Math.max(...await arrivo(tutto, n))); if (n === 3) terza = (await ultimoRound()).id; await rispondono(tutto) }
esito('diretta in ritardo di 6 secondi: i telefoni vedono la domanda prima di poter rispondere', lente.every((x) => x < 2_500), `${lente.join(', ')} ms dopo la TV`)
// Non la prima: si apre appena parte lo Squizz, e uno schermo che sta ancora facendo la prima lettura non la misura apposta.
esito('ogni telefono e la TV scrivono i loro tempi', await finche(async () => new Set((await righe()).filter((r) => r.round === terza).map((r) => r.schermo + r.chi)).size === 11), String((await righe()).length))
esito('il medico se ne accorge da solo e accende la rilettura fitta', await finche(async () => (await stato()).rimedi.fitto), JSON.stringify((await stato()).rimedi))
const [referto] = await leggi('diagnosi_referti?rimedio=not.is.null&order=id&limit=1')
esito('e scrive perché', referto?.causa === 'diretta' && referto.applicato && /arrivano tardi/.test(referto.frase), referto?.frase)

// Si spegne a domanda aperta: la domanda resta dov'è e si può rispondere.
await arrivo(tutto, 5)
const r5 = await ultimoRound()
await rpc('diagnosi_regia', { azione: 'spegni' })
await rispondono(tutto); await finche(async () => (await leggi(`squizz_round?id=eq.${r5.id}`))[0].risposto.length === 10, 5_000)
esito('spento a domanda aperta: rispondono tutti e dieci', (await leggi(`squizz_round?id=eq.${r5.id}`))[0].risposto.length === 10 && !(await stato()).acceso)
await tv.aspetta(() => inTv(tv, 6), 30_000); await pausa(3_000)
esito('e da lì nessuno scrive più', !(await righe()).some((r) => r.round >= r5.id))
esito('nel registro mai il contenuto di una domanda', !/finta|Quella/.test(JSON.stringify([await righe(), await leggi('diagnosi_referti')])))
esito('tutti e dieci sono ancora in gioco', tel.every((p) => p.w.document.querySelector('.sq-telefono, .sq-avviso, .w98-mezzo')))
fine()
