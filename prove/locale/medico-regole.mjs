// Le regole del medico e il ponte col modello, senza schermi né database: tempi inventati, causa e rimedio attesi. Pochi secondi.
import http from 'node:http'
import { ammesso, analizza, conSigle, daSigle, domandaAlModello, leggiModello, promptEasyAde } from '../../src/moduli/squizz/medico.ts'

let falliti = 0
const esito = (nome, ok, extra = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', nome, ok ? '' : extra) }
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const T0 = Date.parse('2026-12-31T20:00:00Z')
const bene = { come: 'diretta', arriva: 250, vista: 290, margine: 2210, diretta: 220, lettura: null, letture_perse: 0, spinta: null, apertura: null, risposta: 180, tentativi: 1, blocco: 40, nascosto: false, rete_giu: 0, diretta_giu: 0, immagine: null, brano: null, rete: '4g', telefono: 'Android Chrome' }
/** Dieci telefoni e la TV, sei domande. `cambia(telefono, domanda)` dice cosa va storto; null = domanda mai arrivata. */
const serata = (cambia = () => ({}), tv = {}) => {
  const domande = [1, 2, 3, 4, 5, 6], righe = []
  for (const d of domande) {
    righe.push({ chi: id(0), schermo: 'tv', round: d, il: new Date(T0 + d * 20_000).toISOString(), dati: { ...bene, come: 'spinta', spinta: 120, apertura: 210, ...tv } })
    for (let t = 1; t <= 10; t++) { const x = cambia(t, d); if (x) righe.push({ chi: id(t), schermo: 'telefono', round: d, il: new Date(T0 + d * 20_000).toISOString(), dati: { ...bene, ...x } }) }
  }
  return { domande: domande.map((i) => ({ id: i, anno: 1994, posizione: i, risposte: 10 })), righe, errori: [] }
}
const dice = (nome, a, causa, rimedi, easyAde = false) => esito(nome, a.causa === causa && a.rimedi.map((r) => `${r.nome}:${r.chi.map((c) => (c === '*' ? '*' : Number(c.slice(-3)))).join()}`).join(' ') === rimedi && a.easyAde === easyAde, JSON.stringify({ ...a, pazienti: undefined }))
const sorda = { come: 'paracadute', arriva: 1400, vista: 1450, margine: 1050, diretta: 4200, lettura: 180 }
const persa = { come: 'spinta', arriva: 3900, vista: 3950, margine: -1450, diretta: null, lettura: 200 }
const reteLenta = { arriva: 3400, vista: 3450, margine: -950, diretta: 3300, lettura: 2600, risposta: 3100 }

dice('niente nel registro', analizza({ domande: [], righe: [], errori: [] }), 'vuoto', '')
dice('serata liscia', analizza(serata()), 'bene', '')
dice('un ritardo isolato non fa scattare niente', analizza(serata((t, d) => (t === 3 && d === 2 ? persa : {}))), 'bene', '')
dice('diretta lenta per tutti: rilettura fitta per tutti', analizza(serata(() => sorda)), 'diretta', 'fitto:*')
dice('un telefono che la diretta non sente più: rilettura fitta e riaprirla, solo a lui', analizza(serata((t) => (t === 4 ? persa : {}))), 'diretta', 'fitto:4 ricollega:4')
dice('già riletta fitta e ancora in ritardo: serve easy-ade', analizza(serata(() => persa), { fitto: { '*': new Date(T0).toISOString() }, ricollega: { '*': new Date(T0).toISOString() } }), 'diretta', '', true)
dice('rimedio appena acceso: gli si dà tempo', analizza(serata(() => persa), { fitto: { '*': new Date(T0 + 118_000).toISOString() }, ricollega: { '*': new Date(T0 + 118_000).toISOString() } }), 'diretta', 'fitto:*')
dice('rete lenta di uno: nessun rimedio, un consiglio', analizza(serata((t) => (t === 7 ? reteLenta : {}))), 'rete', '')
dice('rete lenta di molti: più tempo per leggere', analizza(serata((t) => (t <= 5 ? reteLenta : {}))), 'rete', 'lettura:*')
dice('lento anche il Mac: è il server', analizza(serata(() => reteLenta, { spinta: 2400 })), 'server', 'lettura:*', true)
dice('la TV apre tardi e si blocca', analizza(serata(() => ({}), { apertura: 3800, blocco: 3500 })), 'tv', '', true)
dice('telefono che non riesce a disegnare', analizza(serata((t) => (t === 9 ? { vista: 2900, margine: -400, blocco: 2500 } : {}))), 'telefono', 'leggero:9')
dice('schermo spento: non è un ritardo', analizza(serata((t) => (t === 2 ? { nascosto: true, vista: 9000, margine: -6500, come: 'lettura' } : {}))), 'nascosto', '')
esito('due guai insieme: il più grave davanti, l\'altro non si perde', (() => { const a = analizza(serata((t) => (t === 4 ? persa : t === 9 ? { vista: 2900, margine: -400, blocco: 2500 } : {}))); return a.causa === 'diretta' && a.altro.length === 1 && a.rimedi.length === 3 })())
esito('domanda mai arrivata: si conta', analizza(serata((t, d) => (t === 5 && d === 3 ? null : {}))).pazienti.find((p) => p.chi === id(5)).perse === 1)

const a = analizza(serata((t) => (t === 4 ? persa : {}))), v = serata()
v.errori.push({ chi: id(4), schermo: 'telefono', dati: { dice: 'x is not a function', dove: 'ospiti.js:1' }, il: '' })
const p = promptEasyAde(a, v, { fitto: { [id(4)]: 'x' } }, 2.5, { nome: 'finto', dice: `Colpa di <${id(4)}>` })
esito('il messaggio per easy-ade: sigle, numeri, rimedi ed errori, nessun profilo', !/00000000-/.test(p) && /T4/.test(p) && /rilettura fitta \(telefoni: 1\)/.test(p) && /x is not a function/.test(p) && /niente spoiler/.test(p) && p.length < 6000, p)
esito('al modello solo sigle', !/00000000-/.test(JSON.stringify(domandaAlModello(a, {}, 2.5))))
esito('sigle e nomi, andata e ritorno', conSigle(daSigle('T4 e T10, non T77', a.pazienti), a.pazienti) === 'T4 e T10, non T77' && daSigle('T4', a.pazienti) === `<${id(4)}>`)
esito('il modello non accende rimedi senza numeri', !ammesso('fitto', analizza(serata(() => ({ diretta: 100 })))) && !ammesso('cancella_tutto', a) && ammesso('ricollega', a))
esito('risposte storte del modello', leggiModello(null) === null && leggiModello({ spiegazione: 3 }) === null && leggiModello({ spiegazione: 'Va bene così.', telefoni: 'T1' }).telefoni.length === 0)

// ---------- il ponte, con un finto LM Studio che rifiuta lo schema e scrive attorno al JSON
const viste = []
const finto = http.createServer(async (q, r) => {
  let c = ''; for await (const x of q) c += x
  const m = (s, o) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)) }
  if (q.url === '/v1/models') return m(200, { data: [{ id: 'nomic-embed-text' }, { id: 'grosso' }, { id: 'piccolo' }] })
  if (q.url === '/api/ps') return m(200, { models: [{ name: 'piccolo' }] })
  const b = JSON.parse(c); viste.push(b)
  if (b.response_format) return m(400, { error: 'response_format' })
  m(200, { choices: [{ message: { content: '<think>vediamo {forse}</think>Ecco: ```json\n{"causa":"rete","spiegazione":"La rete di T3 è lenta.","rimedio":"nessuno","telefoni":[],"sicurezza":"alta"}\n``` fatto' } }] })
}).listen(0, '127.0.0.1')
await new Promise((ok) => finto.on('listening', ok))
process.env.LLM_URL = `http://127.0.0.1:${finto.address().port}/v1/`
const { chiedi, estrai, trova } = await import('../../strumenti/medico/llm.mjs')
esito('trova il modello già caricato, mai quello per gli indici', (await trova()).modello === 'piccolo')
const r = await chiedi('s', 'u')
esito('schema rifiutato e testo attorno: si legge lo stesso', leggiModello(r.risposta)?.causa === 'rete' && viste.length === 2 && viste[1].messages[1].content === 'u')
esito('senza JSON niente risposta', estrai('boh') === null && estrai('{rotto') === null)
finto.close()
process.exit(falliti ? 1 : 0)
