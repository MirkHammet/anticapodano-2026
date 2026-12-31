// Offerte pronte e cifra libera sui telefoni, sulle pagine vere (jsdom) col database finto. Si vedono testi, tasti e cosa parte, non l'aspetto. Circa 30 secondi.
import { apri, chi, errori, esito, falliti, leggi, ospiti, rpc } from './pagine.mjs'

await rpc('asta_regia', { azione: 'imposta', valori: { prima_s: 120, rilancio_s: 60, un_lotto_a_testa: false } }, 0)
await rpc('asta_regia', { azione: 'apri', valori: {} }, 0)
const [a, b, c] = [1, 2, 3].map((n) => apri('', ospiti, n))
const campo = (p) => p.w.document.querySelector('input[aria-label="La tua cifra in lire"]')
const vale = (p, v) => p.aspetta(() => campo(p)?.value === v)
const pronte = (p) => [...p.w.document.querySelectorAll('.asta-pronte button')].map((x) => x.textContent).join(' ')
const lotto = async () => (await leggi('asta_lotti?order=id.desc&limit=1'))[0]
const offerta = async (p, lire) => { for (let i = 0; i < 100; i++) { const l = await lotto(); if (l.offerta === lire && l.migliore === chi(p)) return true; await a.aspetta(() => false, 100) } return false }
/** Come chi scrive: React vuole il valore messo dal setter vero. */
const scrivi = (p, testo) => { const i = campo(p); Object.getOwnPropertyDescriptor(p.w.HTMLInputElement.prototype, 'value').set.call(i, testo); i.dispatchEvent(new p.w.Event('input', { bubbles: true })) }

esito('sei offerte pronte, la prima è la base', await vale(c, '10.000') && pronte(c) === '10.000 11.000 12.000 15.000 20.000 60.000', pronte(c))
await c.tocca('+5.000')
esito('+5.000 alza la cifra senza spedirla', await vale(c, '15.000') && (await lotto()).offerta === null)

await a.tocca('10.000')
esito('la cifra libera è l\'offerta più 500', await vale(b, '10.500') && pronte(b) === '10.500 11.000 12.000 15.000 20.000 60.000', pronte(b))
await b.tocca('+1.000'); await b.tocca('+2.000')
esito('i tasti si sommano', await vale(b, '13.500'))
await b.tocca('Torna al rilancio minimo')
esito('↺ torna al rilancio minimo', await vale(b, '10.500'))
esito('la cifra alzata resta finché basta', await vale(c, '15.000'))

campo(b).focus()
esito('toccando il campo si svuota', await vale(b, '') && campo(b).placeholder === 'Da 10.500')
scrivi(b, '33500')
esito('la cifra a mano resta possibile', await vale(b, '33.500'))
campo(b).blur()
await b.tocca('Offri')
esito('Offri spedisce la cifra', await offerta(2, 33_500))
esito('superato, la cifra alzata riparte dal nuovo minimo', await vale(c, '34.000'))
esito('anche chi era in testa riparte da lì', await vale(a, '34.000'))

await c.tocca('34.000')
esito('un tocco solo rilancia di 500', await offerta(3, 34_000))
await vale(a, '34.500')
await a.tocca('+5.000')
await vale(a, '39.500')
await a.tocca('Offri')
esito('la cifra alzata parte con Offri', await offerta(1, 39_500))
// Le tasche: 100.000 a testa. Oltre, tasti spenti.
await b.tocca('+5.000'); await b.tocca('+5.000')
scrivi(b, '98000')
await vale(b, '98.000')
esito('oltre le lire in tasca i tasti sono spenti', ['+5.000'].every((t) => b.tasti(t)[0].disabled) && !b.tasti('+2.000')[0].disabled)
esito('nessun errore in pagina', errori.length === 0, [...new Set(errori)].slice(0, 4).join(' | '))
await rpc('asta_regia', { azione: 'ritira', valori: {} }, 0)
process.exit(falliti ? 1 : 0)
