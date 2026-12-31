// Parla col modello che gira sul Mac: Ollama, LM Studio, llama.cpp, MLX, Jan. Tutti capiscono la stessa lingua (/v1/chat/completions), cambia solo la porta.
// Lo usa vite.config.ts, solo con `npm run preview`. Per scegliere a mano: LLM_URL=http://127.0.0.1:1234 LLM_MODELLO=nome npm run preview
// Prova da solo: node strumenti/medico/llm.mjs

const PORTE = [11434, 1234, 8080, 1337, 8000]
const RICORDA_MS = 60_000
const base = (u) => u.replace(/\/+$/, '').replace(/\/v1$/, '')
const prendi = async (url, ms, opzioni) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), ...opzioni }); if (!r.ok) throw Object.assign(new Error(`${r.status}`), { stato: r.status }); return r.json() }
let noto = null

/** Il primo servizio che risponde e il suo modello, o null. Se ce n'è uno già caricato in memoria si usa quello: gli altri ci metterebbero un minuto. */
export async function trova() {
  if (noto && Date.now() - noto.il < RICORDA_MS) return noto.llm
  const voluto = process.env.LLM_MODELLO
  const uno = async (url) => {
    const modelli = (await prendi(`${url}/v1/models`, 1_500)).data?.map((m) => m.id).filter((m) => typeof m === 'string' && !/embed|whisper|rerank/i.test(m)) ?? []
    if (!modelli.length) return null
    const caricato = await prendi(`${url}/api/ps`, 1_000).then((x) => x.models?.[0]?.name, () => null)
    return { url, modello: voluto ?? (modelli.includes(caricato) ? caricato : modelli[0]) }
  }
  let llm = null
  for (const url of process.env.LLM_URL ? [base(process.env.LLM_URL)] : PORTE.map((p) => `http://127.0.0.1:${p}`)) if ((llm = await uno(url).catch(() => null))) break
  noto = { il: Date.now(), llm }
  return llm
}

/** Il primo oggetto JSON nel testo: i modelli piccoli ci scrivono intorno, quelli che ragionano ci pensano prima ad alta voce. */
export function estrai(testo) {
  const t = String(testo ?? '').replace(/<think>[\s\S]*?<\/think>/g, '')
  for (let da = t.indexOf('{'); da >= 0; da = t.indexOf('{', da + 1)) for (let a = t.lastIndexOf('}'); a > da; a = t.lastIndexOf('}', a - 1)) try { return JSON.parse(t.slice(da, a + 1)) } catch { /* si prova più corto */ }
  return null
}

const SCHEMA = { type: 'object', additionalProperties: false, required: ['causa', 'spiegazione', 'rimedio', 'telefoni', 'sicurezza'], properties: {
  causa: { type: 'string', enum: ['server', 'tv', 'diretta', 'rete', 'telefono', 'nascosto', 'ignoto', 'bene'] }, spiegazione: { type: 'string' },
  rimedio: { type: 'string', enum: ['nessuno', 'fitto', 'ricollega', 'leggero', 'lettura'] }, telefoni: { type: 'array', items: { type: 'string' } }, sicurezza: { type: 'string', enum: ['alta', 'media', 'bassa'] } } }

/** @returns {Promise<{ modello: string, risposta: unknown }>} */
export async function chiedi(sistema, utente, signal) {
  const llm = await trova()
  if (!llm) throw new Error('nessun modello')
  const manda = (forma) => prendi(`${llm.url}/v1/chat/completions`, 0, {
    method: 'POST', signal: AbortSignal.any([AbortSignal.timeout(120_000), ...(signal ? [signal] : [])]), headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: llm.modello, stream: false, temperature: 0.2, max_tokens: 2_000, messages: [{ role: 'system', content: sistema }, { role: 'user', content: utente }], ...forma }),
  })
  // Non tutti accettano lo schema: in quel caso si chiede e basta.
  const r = await manda({ response_format: { type: 'json_schema', json_schema: { name: 'referto', strict: true, schema: SCHEMA } } }).catch((e) => { if (e.stato >= 400 && e.stato < 500) return manda({}); throw e })
  return { modello: llm.modello, risposta: estrai(r.choices?.[0]?.message?.content) }
}

const DA_QUI = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
/** `medico/` nell'anteprima: GET dice che modello c'è, POST {sistema, utente} gli fa una domanda. Solo dal Mac stesso: l'anteprima si vede da tutta la casa, il modello no. */
export async function rispondi(req, res) {
  const manda = (stato, x) => { if (res.destroyed) return; res.statusCode = stato; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(x)) }
  const origine = req.headers.origin
  if (!DA_QUI.has(req.socket.remoteAddress) || (origine && URL.parse(origine)?.host !== req.headers.host)) return manda(403, { errore: 'solo dal Mac' })
  if (req.method === 'GET') return manda(200, { modello: (await trova())?.modello ?? null })
  if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] ?? '')) return manda(405, { errore: 'metodo' })
  // Se la TV rinuncia (è partita una domanda) si ferma anche il modello, così il Mac torna libero.
  const basta = new AbortController()
  res.on('close', () => basta.abort())
  try {
    let corpo = ''
    for await (const c of req) if ((corpo += c).length > 40_000) return manda(413, { errore: 'troppo lungo' })
    const { sistema, utente } = JSON.parse(corpo)
    manda(200, await chiedi(String(sistema), String(utente), basta.signal))
  } catch (e) { manda(502, { errore: String(e.message).slice(0, 200) }) }
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const llm = await trova()
  if (!llm) { console.log('Nessun modello trovato. Apri Ollama o LM Studio (scheda Developer, Start server), poi riprova.'); process.exit(1) }
  console.log(`Trovato ${llm.modello} su ${llm.url}. Gli faccio una domanda di prova...`)
  const t = Date.now()
  const r = await chiedi('Rispondi solo con un oggetto JSON: {"causa": "bene", "spiegazione": "una frase in italiano", "rimedio": "nessuno", "telefoni": [], "sicurezza": "alta"}', 'Va tutto bene, dillo.')
  console.log(r.risposta ? `Risponde in ${((Date.now() - t) / 1000).toFixed(1)} s: ${r.risposta.spiegazione}` : 'Risponde, ma non nella forma giusta: il medico userà solo le sue regole.')
}
