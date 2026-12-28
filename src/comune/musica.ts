import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export type MusicaStato = { modo: 'auto' | 'ferma'; volume: number; salti: number }
export type MusicaTv = { suona: boolean; brano: string | null; link: string | null; problema: string | null; visto_il: string | null }
export type Musica = { stato: MusicaStato; tv: MusicaTv; playlist: Record<number, string> }

/** Comandi della regia, stato vero e playlist. In diretta, con una lettura ogni 5 secondi per sicurezza. */
export function useMusica(): Musica | null {
  const [musica, setMusica] = useState<Musica | null>(null)
  useEffect(() => {
    let vivo = true
    let giro = 0
    const carica = async () => {
      const mio = ++giro
      const [s, t, p] = await Promise.all([
        supabase.from('musica_stato').select('modo, volume, salti').eq('id', 1).maybeSingle(),
        supabase.from('musica_tv').select('suona, brano, link, problema, visto_il').eq('id', 1).maybeSingle(),
        supabase.from('musica_playlist').select('anno, uri'),
      ])
      if (!vivo || mio !== giro || !s.data || !t.data || !p.data) return
      setMusica({ stato: s.data as MusicaStato, tv: t.data, playlist: Object.fromEntries(p.data.map((r) => [r.anno, r.uri])) })
    }
    carica()
    // Nome unico: in regia la usano insieme la barra e la scheda, e due canali con lo stesso nome fanno crollare la pagina.
    const canale = supabase.channel(`musica-${Math.random().toString(36).slice(2)}`)
    for (const table of ['musica_stato', 'musica_tv', 'musica_playlist']) {
      canale.on('postgres_changes', { event: '*', schema: 'public', table }, carica)
    }
    canale.subscribe()
    const t = window.setInterval(carica, 5_000)
    return () => {
      vivo = false
      clearInterval(t)
      supabase.removeChannel(canale)
    }
  }, [])
  return musica
}

/** Accetta il link copiato da Spotify o l'indirizzo spotify:... */
export function uriSpotify(testo: string): string | null {
  const m = testo.match(/(?:open\.spotify\.com\/(?:intl-[a-z]+\/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{10,40})/)
  return m && `spotify:${m[1]}:${m[2]}`
}
