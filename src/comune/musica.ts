import { creaFonte, useFonte } from './diretta'
import { supabase } from './supabase'

/** auto = Spotify; ferma = silenzio; soundtrack = la musica originale dell'attività in onda. */
export type Modo = 'auto' | 'ferma' | 'soundtrack'
/** `volume` è quello del sottofondo, `generale` vale per tutto ciò che esce dalla TV. */
export type MusicaStato = { modo: Modo; volume: number; salti: number; effetti: boolean; generale: number }
export type MusicaTv = { suona: boolean; brano: string | null; link: string | null; problema: string | null; visto_il: string | null }
export type Musica = { stato: MusicaStato; tv: MusicaTv; playlist: Record<number, string> }

const comandi = creaFonte(['musica_stato', 'musica_playlist'], async () => {
  const [s, p] = await Promise.all([
    supabase.from('musica_stato').select('modo, volume, salti, effetti, generale').eq('id', 1).maybeSingle(),
    supabase.from('musica_playlist').select('anno, uri'),
  ])
  if (!s.data || !p.data) return null
  return { stato: s.data as MusicaStato, playlist: Object.fromEntries(p.data.map((r) => [r.anno, r.uri])) as Record<number, string> }
}, { ogniMs: 5_000 })
/** La TV la aggiorna di continuo: non passa dalla diretta, se no ogni battito farebbe lavorare il database per tutti gli schermi. */
const vera = creaFonte([], async () =>
  (await supabase.from('musica_tv').select('suona, brano, link, problema, visto_il').eq('id', 1).maybeSingle()).data as MusicaTv | null, { ogniMs: 8_000, fisso: true })

/** Dopo un comando: chi l'ha dato lo vede subito, senza aspettare la lettura dopo. */
export const rileggiMusica = () => comandi.ricarica()
/** Comandi della regia e playlist: ciò che serve alla TV. */
export const useComandiMusica = () => useFonte(comandi)[0]
/** Il volume generale, da 0 a 1. Finché non si sa, pieno. */
export const useGenerale = () => (useComandiMusica()?.stato.generale ?? 100) / 100
/** Comandi, playlist e cosa suona davvero, per la regia. */
export function useMusica(): Musica | null {
  const [c] = useFonte(comandi)
  const [tv] = useFonte(vera)
  return c && tv && { ...c, tv }
}

/** Accetta il link copiato da Spotify o l'indirizzo spotify:... */
export function uriSpotify(testo: string): string | null {
  const m = testo.match(/(?:open\.spotify\.com\/(?:intl-[a-z]+\/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{10,40})/)
  return m && `spotify:${m[1]}:${m[2]}`
}
