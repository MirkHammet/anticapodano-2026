// Cosa esce dalle casse della TV: soundtrack, effetti, volumi e silenzi, sulle pagine vere (jsdom) col database finto. L'audio è finto: prende nota di cosa parte, quando e quanto forte.
// Dopo `npm run build`. Tutto di fila circa due minuti e mezzo; con PARTE=regia, giochi, squizz o finale solo quel pezzo, meno di un minuto.
// PARTE=strumenti non vuole database: fa suonare davvero l'operaio costruito da `npm run build` e misura cosa ne esce.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import vm from 'node:vm'
import { volume } from '../../strumenti/suoni/misure.mjs'

const fa = (parte) => (process.env.PARTE ? process.env.PARTE === parte : true)
const catalogo = JSON.parse(readFileSync('src/tv/suoni/catalogo.json', 'utf8'))
const { API, apri, chi, errori, esito, falliti, leggi, muto, ospiti, pausa, regiaJs, rpc, testa, tvJs } = await import('./pagine.mjs')
const cambia = (percorso, cosa) => fetch(`${API}/${percorso}`, { method: 'PATCH', headers: testa(), body: JSON.stringify(cosa) })
const vicino = (a, b) => Math.abs(a - b) < 0.02 * Math.max(b, 0.05)

// ---------- l'operaio vero: note, strumenti e volumi
if (fa('strumenti')) {
  const D = 'dist/assets/', costruiti = existsSync(D) ? readdirSync(D) : [], uno = (r) => D + costruiti.find((f) => r.test(f))
  let avvisa
  const w = { console, atob, WebAssembly, TextDecoder, URL, setTimeout, clearTimeout, performance, crypto, importScripts() {}, location: { href: 'http://localhost/' }, postMessage: (m) => avvisa(m),
    fetch: async (u) => { const b = readFileSync(String(u).includes('/assets/') ? D + String(u).split('/').pop() : String(u).replace('file:', '')); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) } } }
  w.self = w
  vm.createContext(w)
  vm.runInContext(readFileSync(uno(/^operaio.*\.js$/), 'utf8'), w)
  w.onmessage({ data: { banco: `file:${uno(/\.sf3$/)}` } })
  const storti = []
  for (const [tondo, pezzi] of [[true, catalogo.brani], [false, catalogo.effetti]]) for (const [nome, { durata, guadagno }] of Object.entries(pezzi)) {
    const { lati } = await new Promise((r) => { avvisa = r; w.onmessage({ data: { nome, midi: `file:src/tv/suoni/midi/${nome}.mid`, durata, tondo } }) })
    if (!lati) { storti.push(`${nome}: muto`); continue }
    const v = volume(lati), db = 20 * Math.log10(guadagno), forte = (tondo ? v.tutto : v.momento) + db
    if (Math.abs(lati[0].length / 44_100 - durata) > 0.01) storti.push(`${nome}: dura ${lati[0].length / 44_100}`)
    if (tondo ? forte < -18.5 || forte > -15.5 : forte < -29 || forte > -11) storti.push(`${nome}: volume ${forte.toFixed(1)}`)
    if (v.picco * guadagno > 1.12) storti.push(`${nome}: picco ${(v.picco * guadagno).toFixed(2)}`)
  }
  esito(`${Object.keys(catalogo.brani).length} soundtrack e ${Object.keys(catalogo.effetti).length} effetti suonati davvero, con durata e volume giusti`, !storti.length, storti.join(' | '))
}

// ---------- casse finte
class Valore {
  constructor(v, ora) { this.ora = ora; this.passi = [{ t: -1, v }] }
  get value() { const t = this.ora(); let prima = this.passi[0]; for (const p of this.passi) { if (p.t <= t) prima = p; else { if (p.piano) return prima.v + ((p.v - prima.v) * (t - prima.t)) / (p.t - prima.t); break } } return prima.v }
  set value(v) { this.passi = [{ t: -1, v }] }
  cancelScheduledValues(t) { this.passi = this.passi.filter((p) => p.t < t || p === this.passi[0]) }
  setValueAtTime(v, t) { this.passi.push({ t, v }); return this }
  linearRampToValueAtTime(v, t) { this.passi.push({ t, v, piano: true }); return this }
  exponentialRampToValueAtTime(v, t) { return this.linearRampToValueAtTime(v, t) }
}
/** Ogni pezzo comincia uguale, anche dopo gli altri. */
const daCapo = async () => { await cambia('serata?id=eq.1', { modulo: 'attesa', annuncio: null }); await cambia('musica_stato?id=eq.1', { modo: 'auto', volume: 50, effetti: true, generale: 100 }) }
const casse = (w, { rotto = false } = {}) => {
  const nate = performance.now(), ora = () => (performance.now() - nate) / 1000
  const c = { nodi: [], bip: [], estratti: [], fotten: [], contesti: 0, ora }
  const nodo = (x) => Object.assign(x, { connect(a) { x.verso = a; return a } })
  w.AudioContext = class {
    constructor() { c.contesti++ }
    get currentTime() { return ora() }
    destination = {}
    resume = async () => undefined
    createGain = () => nodo({ gain: new Valore(1, ora) })
    createDynamicsCompressor = () => nodo(Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release'].map((k) => [k, new Valore(0, ora)])))
    createOscillator = () => nodo({ frequency: new Valore(0, ora), start() { c.bip.push(this.frequency.value) }, stop() {} })
    createBuffer = (_, n, f) => ({ duration: n / f, copyToChannel(l) { this.nome = l.nome } })
    createBufferSource = () => nodo({ loop: false, start(_, da = 0) { this.nome = this.buffer.nome; this.dal = ora(); this.da = da; this.fine = this.loop ? Infinity : ora() + this.buffer.duration - da; c.nodi.push(this) }, stop(t = ora()) { this.fine = Math.min(this.fine, t) } })
  }
  w.Worker = class {
    constructor() { if (rotto) throw new Error('niente operaio') }
    postMessage(m) { if (m.nome) setTimeout(() => this.onmessage({ data: { nome: m.nome, lati: [0, 1].map(() => ({ nome: m.nome, length: Math.round(m.durata * 44_100) })) } }), 30) }
  }
  w.Audio = class {
    constructor(src) { Object.assign(this, { src, volume: 1, currentTime: 0, suona: false }); c.estratti.push(this) }
    load() {}
    async play() { this.suona = true; this.dal = ora() }
    pause() { this.suona = false; this.fine = ora() }
  }
  const rete = w.fetch
  w.fetch = (dove, o) => (/\/estratti\/$/.test(String(dove)) ? Promise.resolve({ ok: true, json: async () => Array.from({ length: 10 }, (_, i) => `000001${31 + i}.mp3`) }) : rete(dove, o))
  w.HTMLCanvasElement.prototype.getContext = () => muto()
  Object.defineProperty(w.HTMLIFrameElement.prototype, 'contentWindow', { get: () => ({ postMessage: (m) => c.fotten.push(m) }) })
  const forza = (n) => { let v = 1; for (let x = n; x; x = x.verso) if (x.gain) v *= x.gain.value; return v }
  /** Le soundtrack che si sentono adesso, con quanta forza rispetto al loro volume di catalogo. */
  c.colonne = () => c.nodi.filter((n) => n.loop && n.fine > ora()).map((n) => ({ nome: n.nome, forza: forza(n) / catalogo.brani[n.nome].guadagno }))
  c.colonna = () => c.colonne().map((x) => x.nome).join()
  c.effetti = (dal = 0) => c.nodi.filter((n) => !n.loop && n.dal >= dal).map((n) => n.nome)
  c.quanti = (nome, dal = 0) => c.effetti(dal).filter((n) => n === nome).length
  c.vivi = () => c.nodi.filter((n) => n.fine > ora())
  return c
}
const apriTv = async (come) => {
  let c
  const p = apri('tv.html', tvJs, 0, (w) => { const f = w.fetch; c = casse(w, come); const x = { fetch: w.fetch }; w.fetch = f; return x })
  await p.tocca('Accendi la TV')
  await p.aspetta(() => p.w.document.querySelector('.tv, .finale'))
  return Object.assign(p, { c })
}


// ---------- regia: tre modi, effetti, volume generale, da qualunque scheda
if (fa('regia')) {
  await daCapo()
  const regia = apri('regia.html', regiaJs, 0)
  let tv = await apriTv()
  const { c } = tv
  await pausa(1_500)
  esito('appena accesa la TV non suona niente', !c.effetti().length && !c.colonna(), c.effetti().join())
  await regia.tocca('Punti')
  await regia.tocca(/^Sottofondo: Musica/)
  esito('il selettore ha Musica, Silenzio e Soundtrack', await regia.aspetta(() => [...regia.w.document.querySelectorAll('.del-modo button')].map((b) => b.textContent).join() === 'Musica,Silenzio,Soundtrack'))
  await regia.tocca('Soundtrack')
  esito('Soundtrack: suona quella dell\'attività in onda', await tv.aspetta(() => c.colonna() === 'attesa') && (await leggi('musica_stato'))[0].modo === 'soundtrack')
  await pausa(1_500)
  const piena = c.colonne()[0].forza
  esito('al volume della musica', vicino(piena, 0.5), piena.toFixed(3))
  await regia.tocca('Suoni della TV')
  for (const v of [90, 80]) { await regia.tocca('Abbassa: volume generale'); await regia.aspetta(() => regia.w.document.querySelector(`.dei-suoni [aria-label="Volume generale ${v}"]`)) }
  esito('volume generale dalla barra, con un\'altra scheda aperta', await tv.aspetta(() => vicino(c.colonne()[0]?.forza ?? 0, 0.4)), c.colonne()[0]?.forza.toFixed(3))
  let t = c.ora()
  await cambia('serata?id=eq.1', { modulo: 'tombola' })
  esito('cambia attività: stacchetto e soundtrack nuova', await tv.aspetta(() => c.colonna() === 'tombola') && c.effetti(t).join() === 'stacco', c.effetti(t).join())
  esito('sotto lo stacchetto la soundtrack si abbassa', c.colonne()[0].forza < 0.2 && await tv.aspetta(() => vicino(c.colonne()[0].forza, 0.4), 6_000))
  t = c.ora()
  await cambia('serata?id=eq.1', { annuncio: 'Prova', annuncio_scade_il: new Date(Date.now() + 4_000).toISOString() })
  esito('annuncio: il suo suono, una volta', await tv.aspetta(() => c.quanti('annuncio', t) === 1))
  await regia.tocca('Effetti spenti'); await regia.aspetta(() => regia.tasti('Effetti spenti')[0].getAttribute('aria-pressed') === 'true')
  await tv.aspetta(() => false, 700); t = c.ora()
  await cambia('serata?id=eq.1', { modulo: 'missioni' })
  await tv.aspetta(() => c.colonna() === 'missioni'); await pausa(500)
  esito('effetti spenti: niente stacchetto, la soundtrack resta', !c.effetti(t).length && c.colonna() === 'missioni')
  esito('e l\'altoparlante nella barra lo dice', regia.tasti(/qualcosa è spento/).length === 1)
  await regia.tocca('Effetti accesi')
  await regia.tocca(/^Sottofondo/); await regia.tocca('Silenzio')
  esito('Silenzio: la soundtrack si spegne', await tv.aspetta(() => !c.colonna()))
  await regia.aspetta(() => regia.tasti('Sottofondo: Silenzio').length)
  await regia.tocca(/^Sottofondo/); await regia.tocca('Soundtrack'); await tv.aspetta(() => c.colonna() === 'missioni')
  esito('riaccesa riprende da dov\'era', c.vivi().at(-1).da > 0.3, c.vivi().at(-1).da.toFixed(1))
  tv.chiudi(); tv = await apriTv(); await tv.aspetta(() => tv.c.colonna() === 'missioni')
  esito('TV ricaricata: soundtrack sì, effetti vecchi no', tv.c.colonna() === 'missioni' && !tv.c.effetti().length, tv.c.effetti().join())
  await regia.tocca('Musica')
  esito('gli stessi comandi nella scheda Musica', await regia.aspetta(() => regia.tasti('Silenzio').length === 1 && regia.tasti('Alza: volume generale').length === 1 && /Soundtrack: Missioni/.test(regia.testo())))
  regia.chiudi(); tv.chiudi()
}

// ---------- giochi: ogni cosa che succede ha il suo suono, solo in TV
if (fa('giochi')) {
  await daCapo()
  await cambia('musica_stato?id=eq.1', { modo: 'soundtrack' })
  const tv = await apriTv(), { c } = tv
  let tel, muta
  tel = apri('', ospiti, 1, (w) => { const f = w.fetch; muta = casse(w); w.fetch = f; return {} })
  await pausa(1_000)
  await rpc('rota_regia', { azione: 'turno', valori: { profilo_id: chi(1) } }); await tv.aspetta('Tocca a')
  let t = c.ora()
  await rpc('rota_regia', { azione: 'gira' })
  esito('ruota: la leva', await tv.aspetta(() => c.quanti('leva', t) === 1))
  const [g] = await leggi('rota_giri?order=id.desc&limit=1')
  await pausa(Date.parse(g.fermo_il) - Date.now() - 700)
  esito('ticchettio degli spicchi, nessun esito prima che si fermi', c.quanti('spicchio', t) > 20 && !['bene', 'male', 'jackpot'].some((n) => c.quanti(n, t)), String(c.quanti('spicchio', t)))
  const atteso = g.esito === 'gadget' ? 'jackpot' : g.esito === 'niente' || (g.valore ?? 0) < 0 ? 'male' : 'bene'
  esito('ferma: il suono dell\'esito', await tv.aspetta(() => c.quanti(atteso, t) === 1), atteso)
  await rpc('asta_regia', { azione: 'imposta', valori: { prima_s: 8, rilancio_s: 6 } })
  t = c.ora()
  await cambia('serata?id=eq.1', { modulo: 'asta' }); await tv.aspetta('Tra poco si apre')
  await rpc('asta_regia', { azione: 'apri' })
  esito('asta: si apre il lotto', await tv.aspetta(() => c.quanti('lotto', t) === 1) && c.colonna() === 'asta')
  const [l] = await leggi('asta_lotti?order=id.desc&limit=1')
  const [ricco] = await leggi('portafogli?order=lire.desc&limit=1')
  const risposta = await fetch(`${API}/rpc/asta_offri`, { method: 'POST', headers: testa(Number(ricco.profilo_id.slice(-1))), body: JSON.stringify({ lotto: l.id, lire: 10_000 }) }).then((r) => r.text())
  const offerto = await tv.aspetta(() => c.quanti('offerta', t) === 1, 4_000)
  esito('offerta, martello e aggiudicato', offerto && await tv.aspetta(() => c.quanti('aggiudicato', t) === 1, 16_000) && c.quanti('martello', t) >= 1, `${[...new Set(c.effetti(t))].join()} ${offerto ? '' : risposta}`)
  t = c.ora()
  await cambia('serata?id=eq.1', { modulo: 'attesa' })
  await rpc('gacha_regia', { azione: 'dai', valori: { chi: [chi(1)], motivo: 'Prova', richiesta: 'audio' } })
  const [p] = await leggi(`palline?profilo_id=eq.${chi(1)}&aperta_il=is.null&order=id.desc&limit=1`)
  await rpc('pallina_apri', { pallina: p?.id }, 1)
  esito('gacha: manovella, pallina e pezzo', await tv.aspetta(() => c.quanti('pezzo', t) + c.quanti('foil', t) === 1, 14_000) && c.quanti('manovella', t) === 4 && c.quanti('pallina', t) === 1)
  await tv.aspetta(() => !tv.w.document.querySelector('.ga-tv'), 14_000)
  t = c.ora()
  await rpc('tutorial_regia', { azione: 'apri' }); await tv.aspetta(() => c.colonna() === 'tutorial'); await tv.aspetta('1/8')
  await rpc('tutorial_regia', { azione: 'pagina', valori: { da: 1, a: 2 } })
  esito('tutorial: si volta pagina', await tv.aspetta(() => c.quanti('pagina', t) === 1, 8_000))
  esito('mai due soundtrack insieme', c.colonne().length === 1)
  esito('il telefono non apre nemmeno l\'audio', !muta.contesti && !muta.nodi.length)
  tel.chiudi(); tv.chiudi()
}

// ---------- brani dello Squizz e Fotten: tutto il resto tace
if (fa('squizz')) {
  await daCapo()
  await cambia('musica_stato?id=eq.1', { modo: 'soundtrack', generale: 80 })
  const tv = await apriTv(), { c } = tv
  await tv.aspetta(() => c.colonna() === 'attesa'); await pausa(1_000)
  await rpc('squizz_regia', { azione: 'tempi', valori: { tempo_s: 9, pausa_s: 6 } })
  await rpc('squizz_regia', { azione: 'brani', valori: { pronti: true } })
  await rpc('squizz_regia', { azione: 'altri_brani', valori: { anno: 1997, quanti: 1 } })
  await tv.aspetta(() => c.estratti.length === 1, 15_000)
  const e = c.estratti[0], visto = c.ora()
  await pausa(700)
  esito('arriva la domanda musicale: la soundtrack è già spenta', !c.vivi().length, c.vivi().map((n) => n.nome).join())
  await tv.aspetta(() => e.suona, 12_000)
  esito('il brano parte al volume generale', e.volume === 0.8, String(e.volume))
  await cambia('musica_stato?id=eq.1', { generale: 60 })
  let sporco = 0, segue = false
  while (e.suona) { sporco = Math.max(sporco, c.vivi().length); segue ||= e.volume === 0.6; await pausa(60) }
  esito('mentre suona non si sente altro, nemmeno il ticchettio', sporco === 0 && !c.effetti(visto).filter((n) => n !== 'stacco').some((n) => c.nodi.some((x) => x.nome === n && x.dal < e.fine && x.dal > visto)))
  esito('e segue il volume generale', segue)
  esito('spento il brano, il suono dell\'esito', await tv.aspetta(() => c.effetti(e.fine - 0.05).some((n) => ['giusta', 'nessuno'].includes(n)), 6_000), c.effetti(visto).join())
  esito('la soundtrack aspetta la fine della domanda', !c.colonna())
  await rpc('squizz_regia', { azione: 'avvia', valori: { anno: 1994, tempo_s: 6 } })
  await tv.aspetta(/Domanda finta numero/, 15_000)
  const t = c.ora()
  esito('domanda senza brano: la soundtrack dello Squizz torna', await tv.aspetta(() => c.colonna() === 'squizz'))
  esito('ticchettio degli ultimi secondi e tempo scaduto', await tv.aspetta(() => c.quanti('tempo', t) === 1, 16_000) && c.quanti('tic', t) >= 4, c.effetti(t).join())
  await rpc('squizz_regia', { azione: 'ferma' })

  await rpc('fotten_regia', { azione: 'indirizzo', valori: { url: 'https://fotten.prova/' } })
  await rpc('fotten_regia', { azione: 'calendario', valori: { chi: [1, 2, 3, 4].map(chi), a_testa: 3 } })
  await cambia('serata?id=eq.1', { modulo: 'fotten' })
  esito('Fotten, tabellone: la sua soundtrack', await tv.aspetta(() => c.colonna() === 'fotten', 10_000))
  await rpc('fotten_regia', { azione: 'via' })
  await tv.aspetta(() => !c.vivi().length)
  const via = c.ora()
  await cambia('serata?id=eq.1', { annuncio: 'Prova', annuncio_scade_il: new Date(Date.now() + 3_000).toISOString() })
  await pausa(3_000)
  esito('si combatte: silenzio, anche per gli annunci', !c.vivi().length && !c.effetti(via).length, c.effetti(via).join())
  const { volume: suo } = (await leggi('fotten_stato'))[0], { generale } = (await leggi('musica_stato'))[0]
  esito('a Fotten arriva il suo volume per quello generale', c.fotten.at(-1)?.volume === Math.round(suo * generale / 100), `${c.fotten.at(-1)?.volume}, da ${suo} e ${generale}`)
  await rpc('fotten_regia', { azione: 'tabellone' })
  esito('finito l\'incontro la soundtrack riprende', await tv.aspetta(() => c.colonna() === 'fotten', 10_000))
  tv.chiudi()
}

// ---------- ultimi dieci secondi e mezzanotte, anche se gli strumenti non si caricano
if (fa('finale')) {
  await daCapo()
  await cambia('musica_stato?id=eq.1', { modo: 'soundtrack' })
  await rpc('prova_regia', { azione: 'accendi' })
  const [tv, rotta] = await Promise.all([apriTv(), apriTv({ rotto: true })])
  await tv.aspetta(() => tv.c.colonna() === 'attesa')
  await rpc('orologio_regia', { azione: 'salta', valori: { secondi: -16 } })
  await tv.aspetta(() => tv.w.document.querySelector('.finale'))
  await pausa(700)
  esito('ultimo minuto: la soundtrack tace', !tv.c.colonna())
  await tv.aspetta(/BUON ANNO/, 25_000); await pausa(500)
  esito('dieci secondi, dieci colpi, poi la mezzanotte', tv.c.quanti('secondo') === 10 && tv.c.quanti('mezzanotte') === 1, `${tv.c.quanti('secondo')} e ${tv.c.quanti('mezzanotte')}`)
  esito('senza strumenti restano i bip di prima', rotta.c.bip.filter((f) => f === 880).length === 10 && rotta.c.bip.filter((f) => f === 1320).length === 1 && !rotta.c.nodi.length, rotta.c.bip.join())
}
esito('nessun errore in pagina', errori.length === 0, [...new Set(errori)].slice(0, 4).join(' | '))
process.exit(falliti ? 1 : 0)
