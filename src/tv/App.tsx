import { useEffect, useRef, useState } from 'react'
import { Attesa, Cancello } from '../comune/sessione'
import { ProviderSerata, useSerata } from '../comune/serata'
import { mancano, useAdesso } from '../comune/orologio'
import { Televideo } from './Televideo'
import { Promemoria } from './Promemoria'
import { Finale, inFinale } from '../comune/Finale'
import { supabase } from '../comune/supabase'
import { trovaModulo } from '../moduli/elenco'
import { MissioneSvelata } from '../moduli/missioni/Svelata'
import { GachaUscito } from '../moduli/gadget/Uscita'
import { PREPARATIVI_TV, SCHERMI_PROPRI, SCHERMI_TV } from './registro'
import { accendiAudio, bip } from './audio'
import { collegaSpotify, completaCollegamento, spotifyCollegato, spotifyPronto } from './spotify'
import { useSottofondo } from './musica'
import { usePromemoria } from './promemoria'
import { useAvatarMancanti } from '../comune/avatarMancanti'

// Una volta sola per apertura: il codice di Spotify non si può usare due volte.
const ritornoSpotify = completaCollegamento()

export default function App() {
  const [accesa, setAccesa] = useState(false)
  return (
    <Cancello soloStaff sottotitolo="TV · solo regia">
      {accesa ? (
        <ProviderSerata><Schermo /></ProviderSerata>
      ) : (
        <div className="centro"><div>
          {/* Il browser concede audio e schermo intero solo dopo un tocco. */}
          <button className="tasto-verde accendi" onClick={() => {
            accendiAudio()
            document.documentElement.requestFullscreen?.().catch(() => undefined)
            setAccesa(true)
          }}>Accendi la TV</button>
          {spotifyPronto && <Spotify />}
          {PREPARATIVI_TV.map((Prepara, i) => <Prepara key={i} />)}
        </div></div>
      )}
    </Cancello>
  )
}

function Spotify() {
  const [stato, setStato] = useState<{ collegato: boolean; errore: string | null } | null>(null)
  useEffect(() => { ritornoSpotify.then((errore) => setStato({ collegato: spotifyCollegato(), errore })) }, [])
  if (!stato) return null
  return (
    <>
      {stato.errore && <p className="errore" role="alert">{stato.errore}</p>}
      {stato.collegato ? <p className="verde">Spotify collegato</p> : <button onClick={collegaSpotify}>Collega Spotify</button>}
    </>
  )
}

function Schermo() {
  const { serata, collegato } = useSerata()
  const ora = useAdesso(100)
  const modulo = trovaModulo(serata?.modulo)
  const finale = serata ? inFinale(serata, ora) : false
  useSchermoSveglio()
  useConferma(serata ? (finale ? 'finale' : modulo.id) : null)
  const secondi = serata ? mancano(serata.mezzanotte, ora).totale_s : null
  useBip(finale ? secondi : null)
  useSottofondo(serata ? !finale && modulo.musica === 'sottofondo' : null, serata?.anno ?? null)

  const promemoria = usePromemoria(serata, ora)
  // Mai durante un gioco a tempo: per mezzo secondo la pagina si ferma.
  useAvatarMancanti(!!serata && !finale && ['attesa', 'classifica', 'missioni'].includes(modulo.id))

  if (!serata || secondi === null) return <Attesa />
  if (finale) return <Finale serata={serata} ora={ora} />
  const Contenuto = SCHERMI_TV[modulo.id] ?? SCHERMI_TV.attesa
  const annuncio = serata.annuncio && serata.annuncio_scade_il && Date.parse(serata.annuncio_scade_il) > ora ? serata.annuncio : null
  return (
    <div className="tv">
      {SCHERMI_PROPRI.has(modulo.id) ? <Contenuto /> : <Televideo pagina={modulo.pagina}><Contenuto /></Televideo>}
      <MissioneSvelata ferma={modulo.musica === 'muta' || modulo.id === 'asta' || modulo.id === 'rota'} />
      <GachaUscito ferma={modulo.musica === 'muta' || modulo.id === 'asta'} />
      {annuncio && <p className="tv-annuncio">{annuncio}</p>}
      {promemoria !== null && <Promemoria minuti={promemoria} alCentro={modulo.id === 'squizz'} />}
      {!collegato && <p className="avviso tv-avviso">Rete assente, ci riprovo da solo</p>}
    </div>
  )
}

/** Dice alla regia cosa si vede davvero in TV: subito a ogni cambio, poi ogni 10 secondi. */
function useConferma(modulo: string | null) {
  useEffect(() => {
    if (!modulo) return
    const manda = async () => {
      await supabase.from('tv_stato').update({ modulo, visto_il: new Date().toISOString() }).eq('id', 1)
    }
    manda()
    const t = window.setInterval(manda, 10_000)
    return () => clearInterval(t)
  }, [modulo])
}

function useBip(secondi: number | null) {
  const ultimo = useRef<number | null>(null)
  useEffect(() => {
    if (secondi === null || secondi === ultimo.current) return
    const primo = ultimo.current === null
    ultimo.current = secondi
    if (secondi > 0 && secondi <= 10) bip(880, 0.12)
    else if (secondi === 0 && !primo) bip(1320, 1.2)
  }, [secondi])
}

/** Lo schermo non deve spegnersi: il blocco si riprende quando la pagina torna visibile. */
function useSchermoSveglio() {
  useEffect(() => {
    let blocco: WakeLockSentinel | null = null
    const prendi = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator) || (blocco && !blocco.released)) return
      blocco = await navigator.wakeLock.request('screen').catch(() => null)
    }
    prendi()
    const t = window.setInterval(prendi, 60_000)
    document.addEventListener('visibilitychange', prendi)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', prendi)
      blocco?.release().catch(() => undefined)
    }
  }, [])
}
