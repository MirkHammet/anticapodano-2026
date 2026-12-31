// Ogni richiesta al database passa di qui. Il 31/12 lo Squizz si è bloccato due volte: le letture date per perse restavano in piedi sul server
// mentre ne partivano di nuove. Qui una richiesta lenta si chiude davvero, e ogni schermo ne tiene aperte poche per volta.

/** Oltre questo tempo, attesa del turno compresa, la richiesta si interrompe. */
const MASSIMO_MS = 7_500
/** Letture insieme per pagina. Squizz e comandi non fanno la fila. */
const INSIEME = 4
const LETTE_CON_RPC = /\/rpc\/(tombola_vedi|tombola_elenco|tombola_coperti|missioni_elenco|squizz_scorte|prova_materiale|fotten_accesso)\b/

let aperte = 0
const fila: (() => void)[] = []
const libera = () => { const primo = fila.shift(); if (primo) primo(); else aperte-- }

export const richiesta: typeof fetch = async (dove, come) => {
  const url = typeof dove === 'string' ? dove : dove instanceof URL ? dove.href : dove.url
  if (!url.includes('/rest/v1/')) return fetch(dove, come)
  const metodo = (come?.method ?? 'GET').toUpperCase()
  const inFila = (metodo === 'GET' && !/\/rest\/v1\/squizz_(stato|round)\b/.test(url)) || LETTE_CON_RPC.test(url)
  const freno = new AbortController()
  const ferma = () => freno.abort(new DOMException('Richiesta interrotta', 'AbortError'))
  const suo = come?.signal
  if (suo?.aborted) ferma()
  suo?.addEventListener('abort', ferma)
  const scade = setTimeout(ferma, MASSIMO_MS)
  let miaVolta = false
  try {
    if (inFila) {
      if (aperte < INSIEME) aperte++
      else await new Promise<void>((ok, no) => {
        const via = () => { freno.signal.removeEventListener('abort', smetti); ok() }
        const smetti = () => { fila.splice(fila.indexOf(via), 1); no(freno.signal.reason) }
        fila.push(via)
        freno.signal.addEventListener('abort', smetti, { once: true })
      })
      miaVolta = true
    }
    return await fetch(dove, { ...come, signal: freno.signal })
  } finally {
    if (miaVolta) libera()
    clearTimeout(scade)
    suo?.removeEventListener('abort', ferma)
  }
}
