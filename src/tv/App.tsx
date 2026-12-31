import { useEffect, useRef, useState } from 'react'
import { Attesa, Cancello } from '../comune/sessione'
import { ProviderSerata, useSerata } from '../comune/serata'
import { useSchermoSveglio } from '../comune/schermoSveglio'
import { useMedico } from './medico'
import { adesso, mancano, useAdesso } from '../comune/orologio'
import { Finestra, Icona, Spunta } from '../comune/win98/Win98'
import { Annuncio } from './Annuncio'
import { AvvisoAnno, useAvvisoAnno } from './AvvisoAnno'
import { Finale } from './Finale'
import { Prossima } from './Prossima'
import { Promemoria } from './PromemoriaTv'
import { inFinale } from '../comune/finale'
import { supabase } from '../comune/supabase'
import { trovaModulo } from '../moduli/elenco'
import { useSuona } from '../moduli/fotten/motore'
import { MissioneSvelata } from '../moduli/missioni/Svelata'
import { TombolaInTv } from '../moduli/tombola/Sopra'
import { CambioAnno } from '../moduli/gadget/CambioAnno'
import { GachaUscito } from '../moduli/gadget/Uscita'
import { PREPARATIVI_TV, SCHERMI_TV } from './registro'
import { accendiAudio } from './audio'
import { effetto, useEffetto } from '../comune/suono'
import { collegaSpotify, completaCollegamento, spotifyCollegato, spotifyPronto } from './spotify'
import { useSottofondo, useSuoni } from './musica'
import { useAppenaFinito, useInGioco, useOccupata } from './occupata'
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
        <div className="accensione w98 w98-scrivania">
          <Finestra titolo="Accensione della TV" icona="tv" avviso>
            <div className="accensione-corpo">
              <div className="accensione-fianco" aria-hidden><Icona nome="tv" lato={128} /><b>Anticapo&shy;dano<strong>98</strong></b></div>
              <div>
                <p><b>Premi una volta sola, qui sul Mac.</b></p>
                <p>Serve a far suonare la TV e a passare a schermo intero.</p>
                {spotifyPronto && <Spotify />}
                {PREPARATIVI_TV.map((Prepara, i) => <Prepara key={i} />)}
                {/* Il browser concede audio e schermo intero solo dopo un tocco. */}
                <button className="w98-principale" onClick={() => {
                  accendiAudio()
                  document.documentElement.requestFullscreen?.().catch(() => undefined)
                  setAccesa(true)
                }}>Accendi la TV</button>
              </div>
            </div>
          </Finestra>
        </div>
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
      {stato.errore && <p className="accesso-errore" role="alert"><Icona nome="errore" />{stato.errore}</p>}
      {stato.collegato ? <Spunta si>Spotify collegato</Spunta> : <button onClick={collegaSpotify}><Icona nome="nota" />Collega Spotify</button>}
    </>
  )
}

function Schermo() {
  const { serata, collegato } = useSerata()
  const ora = useAdesso(100)
  const modulo = trovaModulo(serata?.modulo)
  const finale = serata ? inFinale(serata, ora) : false
  const occupata = useOccupata(modulo.id)
  const appenaFinito = useAppenaFinito(modulo.id, occupata)
  const suona = useSuona(modulo.id)
  /** Il modulo in onda ha i suoi suoni: la musica tace e gli avvisi si fanno piccoli. */
  const muta = modulo.musica === 'muta' || suona
  useSchermoSveglio()
  useConferma(serata ? (finale ? 'finale' : modulo.id) : null)
  const secondi = serata ? mancano(serata.mezzanotte, ora).totale_s : null
  useConto(finale ? secondi : null)
  useSottofondo(serata ? !finale && !muta : null, serata?.anno ?? null)
  useSuoni(serata && !finale ? modulo.id : null, suona)

  const promemoria = usePromemoria(serata, ora)
  useEffetto(serata ? (finale ? null : modulo.id) : undefined, 'stacco')
  useEffetto(serata ? (serata.annuncio && !finale ? serata.annuncio_scade_il : null) : undefined, 'annuncio')
  useEffetto(serata ? promemoria : undefined, 'promemoria')
  const [svelata, setSvelata] = useState(false)
  const [gacha, setGacha] = useState(false)
  const [cambio, setCambio] = useState(false)
  const [tombola, setTombola] = useState(false)
  const annuncio = serata?.annuncio && serata.annuncio_scade_il && Date.parse(serata.annuncio_scade_il) > ora ? serata.annuncio : null
  // Le pagine di un anno e del tutorial si lasciano coprire, come col promemoria: se no con la catena non resterebbe mai un momento libero.
  const inGioco = useInGioco() || (occupata && modulo.id !== 'anni' && modulo.id !== 'tutorial')
  const anno = useAvvisoAnno(!serata || finale || inGioco || appenaFinito || cambio || svelata || gacha || tombola || !!annuncio || promemoria !== null)
  useEffetto(serata ? anno.anno : undefined, 'promemoria')
  useMedico(inGioco || suona)
  // Mai durante un gioco a tempo: per mezzo secondo la pagina si ferma.
  useAvatarMancanti(!!serata && !finale && ['attesa', 'classifica', 'missioni'].includes(modulo.id))

  if (!serata || secondi === null) return <Attesa />
  if (finale) return <Finale serata={serata} ora={ora} />
  const Contenuto = SCHERMI_TV[modulo.id] ?? SCHERMI_TV.attesa
  return (
    <div className="tv">
      <Contenuto />
      <MissioneSvelata ferma={muta || modulo.id === 'asta' || modulo.id === 'rota' || anno.prenotato} inScena={setSvelata} />
      <GachaUscito ferma={occupata || cambio || anno.prenotato} inScena={setGacha} />
      <CambioAnno inScena={setCambio} />
      <TombolaInTv ferma={occupata || anno.prenotato || appenaFinito || cambio || svelata || gacha || !!annuncio || promemoria !== null} inScena={setTombola} />
      {annuncio && <Annuncio testo={annuncio} piccolo={muta || modulo.id === 'asta' || modulo.id === 'rota'} />}
      <Prossima nascosta={promemoria !== null || !!annuncio || tombola || anno.anno !== null} />
      {anno.anno !== null && <AvvisoAnno anno={anno.anno} prima={anno.prima} />}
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
      await supabase.from('tv_stato').update({ modulo, visto_il: new Date(adesso()).toISOString() }).eq('id', 1)
    }
    manda()
    const t = window.setInterval(manda, 10_000)
    return () => clearInterval(t)
  }, [modulo])
}

/** Gli ultimi dieci secondi e la mezzanotte. */
function useConto(secondi: number | null) {
  const ultimo = useRef<number | null>(null)
  useEffect(() => {
    if (secondi === null || secondi === ultimo.current) return
    const primo = ultimo.current === null
    ultimo.current = secondi
    if (secondi > 0 && secondi <= 10) effetto('secondo')
    else if (secondi === 0 && !primo) effetto('mezzanotte')
  }, [secondi])
}
