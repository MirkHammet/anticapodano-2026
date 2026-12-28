import { creaFonte, useFonte } from './diretta'
import { supabase } from './supabase'

export type MusicaStato = { modo: 'auto' | 'ferma'; volume: number; salti: number }
export type MusicaTv = { suona: boolean; brano: string | null; link: string | null; problema: string | null; visto_il: string | null }
export type Musica = { stato: MusicaStato; tv: MusicaTv; playlist: Record<number, string> }

const comandi = creaFonte(['musica_stato', 'musica_playlist'], async () => {
  const [s, p] = await Promise.all([
    supabase.from('musica_stato').select('modo, volume, salti').eq('id', 1).maybeSingle(),
    supabase.from('musica_playlist').select('anno, uri'),
  ])
  if (!s.data || !p.data) return null
  return { stato: s.data as MusicaStato, playlist: Object.fromEntries(p.data.map((r) => [r.anno, r.uri])) as Record<number, string> }
}, { ogniMs: 5_000 })
const vera = creaFonte(['musica_tv'], async () =>
  (await supabase.from('musica_tv').select('suona, brano, link, problema, visto_il').eq('id', 1).maybeSingle()).data as MusicaTv | null, { ogniMs: 5_000 })

/** Comandi della regia e playlist: ciò che serve alla TV. */
export const useComandiMusica = () => useFonte(comandi)[0]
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
