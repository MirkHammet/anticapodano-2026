// Comune alle due prove del medico: TV, regia e telefoni in jsdom, il modello finto sulla porta 3199 e la mano di chi gioca.
import http from 'node:http'
// Qui Realtime serve sempre: proprio per romperlo.
process.env.DIRETTA = 'si'
export const pagine = await import('./pagine.mjs')
const { apri, esito, muto, ospiti, pausa, regiaJs, leggi, tvJs } = pagine

/** Cosa si è chiesto al modello finto. */
export const domandeAlModello = []
export const modelloFinto = () => http.createServer(async (q, r) => {
  let c = ''; for await (const x of q) c += x
  r.writeHead(200, { 'content-type': 'application/json' })
  if (q.url === '/v1/models') return r.end(JSON.stringify({ data: [{ id: 'modello-finto' }] }))
  if (q.url !== '/v1/chat/completions') return r.end('{}')
  domandeAlModello.push(c)
  r.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ causa: 'diretta', spiegazione: 'Gli avvisi in diretta arrivano tardi, per esempio a T1.', rimedio: 'fitto', telefoni: [], sicurezza: 'alta' }) } }] }))
}).listen(3199, '127.0.0.1')

/** La TV parla col ponte dell'anteprima vera (4173), che parla col modello finto. */
const conPonte = (w) => { const prima = w.fetch; return { fetch: (dove, o) => (String(dove).endsWith('/medico/') ? fetch(`http://localhost:4173${dove}`, { ...o, signal: undefined }) : prima(dove, o)) } }
const disegna = (p) => { p.w.HTMLCanvasElement.prototype.getContext = () => muto(); return p }
export const apriTutto = async (telefoni) => {
  const regia = apri('regia.html', regiaJs, 0), tv = disegna(apri('tv.html', tvJs, 0, conPonte)); await tv.tocca('Accendi la TV')
  const tel = telefoni.map((n) => disegna(apri('', ospiti, n)))
  await Promise.all([tv, regia, ...tel].map((p) => p.aspetta(() => p.testo().length > 60 && !/Attendere/.test(p.testo()), 20_000)))
  return { regia, tv, tel }
}
export const righe = async () => (await leggi('rpc/diagnosi_vedi?ultime=60')).righe ?? []
export const stato = async () => (await leggi('diagnosi_stato'))[0]
export const ultimoRound = async () => (await leggi('squizz_round?order=id.desc&limit=1'))[0]
/** Vero appena succede, falso se non succede in tempo. */
export const finche = async (vero, ms = 15_000) => { for (const fine = Date.now() + ms; Date.now() < fine; await pausa(200)) if (await vero()) return true; return false }
export const inTv = (tv, n) => new RegExp(`Domanda ${n}( |$)`).test(tv.w.document.querySelector('.sq-tv h2')?.textContent ?? '')
const vede = (p, n) => [...p.w.document.querySelectorAll('.sq-telefono h2 span:last-child')].some((s) => s.textContent === String(n))
/** Quanto dopo la TV la domanda n si vede su ogni telefono. */
export const arrivo = async ({ tv, tel }, n) => {
  if (!await tv.aspetta(() => inTv(tv, n), 30_000)) throw new Error(`domanda ${n} mai in TV`)
  const t = Date.now()
  return Promise.all(tel.map(async (p) => (await p.aspetta(() => vede(p, n), 9_000) ? Date.now() - t : Infinity)))
}
/** Tutti rispondono: la domanda si chiude prima del tempo, com'è alla festa. */
export const rispondono = ({ tel }) => Promise.all(tel.map(async (p, i) => {
  const b = () => [...p.w.document.querySelectorAll('.sq-opzioni button:not([disabled])')]
  if (await p.aspetta(() => b().length === 4, 6_000)) { await pausa(60 * i); b()[i % 4]?.click() }
}))
export const fine = () => { esito('nessun errore in pagina', pagine.errori.length === 0, pagine.errori.slice(0, 4).join(' | ')); process.exit(pagine.falliti ? 1 : 0) }
