import { useEffect, useRef } from 'react'
import { supabase } from '../comune/supabase'
import { adesso } from '../comune/orologio'
import { useComandiMusica } from '../comune/musica'
import { regola } from './audio'
import { ascolto, ferma, metteVolume, salta, spotifyCollegato, spotifyPronto, suona } from './spotify'

const OGNI_MS = 4_000
/** Se non cambia niente, la regia sa che la TV c'è ogni tanto e non a ogni giro. */
const VIVO_MS = 10_000

/**
 * Sottofondo comandato dalla serata: suona o tace secondo il modulo in onda, con la playlist dell'anno in corso.
 * Interviene solo quando cambia qualcosa: se qualcuno mette in pausa o cambia brano dall'app di Spotify, vince lui
 * fino al prossimo cambio di modulo, di anno o di comando dalla regia.
 */
export function useSottofondo(vuoleMusica: boolean | null, anno: number | null) {
  const musica = useComandiMusica()
  const deve = vuoleMusica === null || !musica ? null : {
    suona: vuoleMusica && musica.stato.modo === 'auto',
    playlist: musica.playlist[anno ?? 0] ?? musica.playlist[0] ?? null,
    volume: Math.round(musica.stato.volume * musica.stato.generale / 100),
    salti: musica.stato.salti,
  }
  const voluto = useRef(deve)
  voluto.current = deve
  const passo = useRef<() => void>(() => undefined)

  useEffect(() => {
    if (!spotifyPronto) return
    let vivo = true
    let inCorso = false
    let ancora = false
    // Ultimo stato applicato con successo: ciò che fallisce si riprova al giro dopo.
    let suonava: boolean | null = null
    let playlist: string | null = null
    let volume: number | null = null
    let salti: number | null = null
    let detto = ''
    let dettoIl = 0

    const giro = async () => {
      const v = voluto.current
      if (!v || !vivo) return
      if (inCorso) { ancora = true; return }
      inCorso = true
      let problema: string | null = null
      let ora = { suona: false, brano: null as string | null, link: null as string | null }
      try {
        if (!spotifyCollegato()) throw new Error('Spotify è da ricollegare sulla TV')
        if (v.suona !== suonava || (v.suona && v.playlist !== playlist)) {
          if (v.suona) {
            if (v.playlist !== playlist || !(await ascolto()).suona) await suona(v.playlist !== playlist ? v.playlist : null)
            playlist = v.playlist
          } else if ((await ascolto()).suona) await ferma()
          suonava = v.suona
        }
        if (salti !== null && v.salti !== salti && v.suona) await salta()
        salti = v.salti
        if (v.volume !== volume && v.suona) {
          await metteVolume(v.volume)
          volume = v.volume
        }
        ora = await ascolto()
      } catch (e) {
        problema = e instanceof Error && e.name === 'Error' ? e.message : 'Spotify non si raggiunge'
      } finally {
        inCorso = false
      }
      const dire = JSON.stringify([ora, problema])
      if (dire !== detto || Date.now() - dettoIl > VIVO_MS) {
        const { error } = await supabase.from('musica_tv').update({ ...ora, problema, visto_il: new Date(adesso()).toISOString() }).eq('id', 1)
        if (!error) { detto = dire; dettoIl = Date.now() }
      }
      if (ancora) { ancora = false; giro() }
    }
    passo.current = giro
    giro()
    const t = window.setInterval(giro, OGNI_MS)
    return () => {
      vivo = false
      clearInterval(t)
    }
  }, [])

  // Un cambio non aspetta il giro successivo.
  useEffect(() => { passo.current() }, [deve?.suona, deve?.playlist, deve?.volume, deve?.salti])
}

/**
 * Soundtrack, effetti e volume generale secondo i comandi della regia.
 * @param colonna il modulo in onda, o null quando la soundtrack non c'entra (finale, o ancora non si sa).
 * @param zitta schermo e audio sono di Fotten.
 */
export function useSuoni(colonna: string | null, zitta: boolean) {
  const s = useComandiMusica()?.stato
  const [soundtrack, volume, generale, effetti] = [s?.modo === 'soundtrack', (s?.volume ?? 50) / 100, (s?.generale ?? 100) / 100, s?.effetti ?? true]
  useEffect(() => { regola({ generale, volume, effetti, zitta, colonna: soundtrack ? colonna : null }) }, [generale, volume, effetti, zitta, soundtrack, colonna])
  // Una pagina che riparte (modalità test) non lascia suonare quella di prima.
  useEffect(() => () => regola({ zitta: false, colonna: null }), [])
}
