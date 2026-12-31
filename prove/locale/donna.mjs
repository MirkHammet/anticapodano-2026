// Avatar da donna: il tasto in regia, sulla pagina vera. Senza browser, come orologio.mjs: si vedono testi e tasti, non il disegno. Circa 20 secondi.
import { apri, chi, errori, esito, falliti, leggi, regiaJs } from './pagine.mjs'

const regia = apri('regia.html', regiaJs, 0)
await regia.aspetta('Manda in onda')
await regia.tocca(/^Facce, test/)
const persone = await leggi('profili'), lei = persone.find((p) => p.id === chi(1))
const T = `Avatar da donna per ${lei.nome}`
const premuto = (atteso) => regia.aspetta(() => regia.tasti(T)[0]?.getAttribute('aria-pressed') === String(atteso))
const segnata = async () => (await leggi(`profili?id=eq.${chi(1)}`))[0].donna
esito('il tasto c\'è per tutti, spento', await premuto(false) && regia.tasti(/^Avatar da donna per/).length === persone.length, `${persone.length} persone`)
await regia.tocca(T)
esito('un tocco segna', await premuto(true) && await segnata() === true && regia.w.document.querySelectorAll('[aria-label^="Avatar da donna"][aria-pressed=true]').length === 1)
await regia.tocca(T)
esito('un altro toglie', await premuto(false) && await segnata() === false)
esito('nessun errore in pagina', errori.length === 0, [...new Set(errori)].slice(0, 4).join(' | '))
process.exit(falliti ? 1 : 0)
