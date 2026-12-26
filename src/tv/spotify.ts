import { SPOTIFY_CLIENT_ID } from '../comune/config'

// Collegamento a Spotify, solo sulla pagina TV. Il permesso resta nel browser del Mac: mai nel database o nel codice.
// Flusso PKCE, senza segreti: https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
const CHIAVE = 'anticapodano-2026-spotify'
const CHIAVE_VERIFICA = 'anticapodano-2026-spotify-verifica'
const PERMESSI = 'user-read-playback-state user-modify-playback-state'
const API = 'https://api.spotify.com/v1/me/player'

type Gettoni = { accesso: string; rinnovo: string; scade: number }

export const spotifyPronto = SPOTIFY_CLIENT_ID !== ''
const leggi = (): Gettoni | null => JSON.parse(localStorage.getItem(CHIAVE) ?? 'null')
export const spotifyCollegato = () => leggi() !== null
export const scollegaSpotify = () => localStorage.removeItem(CHIAVE)

const ritorno = () => window.location.origin + window.location.pathname
const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export async function collegaSpotify(): Promise<void> {
  const verifica = base64url(crypto.getRandomValues(new Uint8Array(48)))
  const stato = `spotify-${crypto.randomUUID()}`
  sessionStorage.setItem(CHIAVE_VERIFICA, JSON.stringify({ verifica, stato }))
  const impronta = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifica))
  window.location.assign('https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID, response_type: 'code', redirect_uri: ritorno(), scope: PERMESSI, state: stato,
    code_challenge_method: 'S256', code_challenge: base64url(new Uint8Array(impronta)),
  }))
}

async function chiediGettoni(corpo: Record<string, string>): Promise<void> {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', body: new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, ...corpo }), signal: AbortSignal.timeout(10_000),
  })
  // 400 = permesso scaduto o ritirato: serve un nuovo collegamento. Gli altri errori sono passeggeri.
  if (r.status === 400) scollegaSpotify()
  if (!r.ok) throw new Error('Spotify non ha accettato il collegamento')
  const d = await r.json()
  const gettoni: Gettoni = { accesso: d.access_token, rinnovo: d.refresh_token ?? corpo.refresh_token, scade: Date.now() + d.expires_in * 1000 }
  localStorage.setItem(CHIAVE, JSON.stringify(gettoni))
}

/** Da chiamare una volta all'apertura della pagina: completa il collegamento se si torna da Spotify. */
export async function completaCollegamento(): Promise<string | null> {
  const p = new URLSearchParams(window.location.search)
  const stato = p.get('state')
  if (!stato?.startsWith('spotify-')) return null
  window.history.replaceState(null, '', ritorno())
  const attesa = JSON.parse(sessionStorage.getItem(CHIAVE_VERIFICA) ?? 'null')
  sessionStorage.removeItem(CHIAVE_VERIFICA)
  const codice = p.get('code')
  if (!codice || attesa?.stato !== stato) return 'Spotify non è stato collegato. Riprova.'
  try {
    await chiediGettoni({ grant_type: 'authorization_code', code: codice, redirect_uri: ritorno(), code_verifier: attesa.verifica })
    return null
  } catch {
    return 'Spotify non è stato collegato. Riprova.'
  }
}

let rinnovo: Promise<void> | null = null
async function gettone(): Promise<string> {
  const g = leggi()
  if (!g) throw new Error('Spotify è da ricollegare')
  if (g.scade - Date.now() > 60_000) return g.accesso
  // Un solo rinnovo alla volta: Spotify può cambiare il gettone di rinnovo a ogni uso.
  rinnovo ??= chiediGettoni({ grant_type: 'refresh_token', refresh_token: g.rinnovo }).finally(() => { rinnovo = null })
  await rinnovo
  return leggi()!.accesso
}

async function chiama(metodo: string, via: string, corpo?: object): Promise<any> {
  const r = await fetch(API + via, {
    method: metodo, body: corpo && JSON.stringify(corpo), signal: AbortSignal.timeout(8_000),
    headers: { Authorization: `Bearer ${await gettone()}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
  })
  if (r.status === 429) throw new Error('Spotify chiede di rallentare')
  if (r.status === 403) throw new Error('Spotify ha rifiutato il comando')
  if (!r.ok) throw new Error(`Spotify non risponde (${r.status})`)
  // Alcuni comandi riescono con un corpo vuoto o che non è JSON.
  return r.status === 204 ? null : r.json().catch(() => null)
}

export type Ascolto = { suona: boolean; brano: string | null; link: string | null }

export async function ascolto(): Promise<Ascolto> {
  const d = await chiama('GET', '')
  const b = d?.item
  return {
    suona: !!d?.is_playing,
    brano: b ? [b.name, b.artists?.map((a: { name: string }) => a.name).join(', ')].filter(Boolean).join(' - ') : null,
    link: b?.external_urls?.spotify ?? null,
  }
}

/** L'app di Spotify sul Mac: la musica deve uscire dalle casse, non da un telefono rimasto collegato. */
async function dispositivo(): Promise<string> {
  const { devices } = await chiama('GET', '/devices')
  const d = devices.find((x: { type: string }) => x.type === 'Computer')
  if (!d) throw new Error("Apri l'app di Spotify sul Mac")
  return d.id
}

export async function suona(playlist: string | null): Promise<void> {
  const id = await dispositivo()
  if (playlist) await chiama('PUT', `/shuffle?state=true&device_id=${id}`).catch(() => undefined)
  await chiama('PUT', `/play?device_id=${id}`, playlist ? { context_uri: playlist } : undefined)
}
export const ferma = () => chiama('PUT', '/pause')
export const salta = () => chiama('POST', '/next')
export const metteVolume = async (v: number) => chiama('PUT', `/volume?volume_percent=${v}&device_id=${await dispositivo()}`)
