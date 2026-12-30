import { useState, type FormEvent } from 'react'
import { supabase } from '../comune/supabase'
import { rileggiMusica, uriSpotify, useMusica, type Modo, type MusicaStato } from '../comune/musica'
import { useSerata } from '../comune/serata'
import { useAdesso } from '../comune/orologio'
import { Blocchi } from '../comune/win98/Win98'
import { trovaModulo } from '../moduli/elenco'
import { Errore, Gruppo, Luce } from './Pezzi'

const ANNI = Array.from({ length: 12 }, (_, i) => 1989 + i)

export function useComandoMusica() {
  const [errore, setErrore] = useState<string | null>(null)
  const comanda = async (cambi: Partial<MusicaStato>) => {
    const { data, error } = await supabase.from('musica_stato').update(cambi).eq('id', 1).select('id')
    setErrore(error || !data?.length ? 'Comando non arrivato. Riprova.' : null)
    rileggiMusica()
  }
  return { comanda, errore }
}

export const MODI: [modo: Modo, nome: string, icona: string][] = [['auto', 'Musica', 'nota'], ['ferma', 'Silenzio', 'muto'], ['soundtrack', 'Soundtrack', 'cassetta']]

/** Un volume da 0 a 100, a passi di dieci. */
function Livello({ nome, valore, cambia }: { nome: string; valore: number; cambia: (v: number) => void }) {
  const passo = (d: number) => cambia(Math.min(100, Math.max(0, valore + d)))
  return (
    <div className="riga regia-volume">
      <span>{nome}</span>
      <button aria-label={`Abbassa: ${nome.toLowerCase()}`} onClick={() => passo(-10)}>-10</button>
      <div className="regia-livello" role="img" aria-label={`${nome} ${valore}`}><Blocchi resta={valore / 100} quanti={10} /></div>
      <button aria-label={`Alza: ${nome.toLowerCase()}`} onClick={() => passo(10)}>+10</button>
      <b>{valore}</b>
    </div>
  )
}

/** Volume generale della TV ed effetti sonori: nella barra, nella scheda Musica e nella mini regia. */
export function Suoni({ stato, comanda }: { stato: MusicaStato; comanda: (cambi: Partial<MusicaStato>) => void }) {
  return (
    <>
      <Livello nome="Volume generale" valore={stato.generale} cambia={(generale) => comanda({ generale })} />
      <div className="riga regia-effetti">
        <span>Effetti sonori</span>
        <button aria-pressed={stato.effetti} aria-label="Effetti accesi" onClick={() => comanda({ effetti: true })}>Accesi</button>
        <button aria-pressed={!stato.effetti} aria-label="Effetti spenti" onClick={() => comanda({ effetti: false })}>Spenti</button>
      </div>
    </>
  )
}

/** Il sottofondo: Spotify o le soundtrack originali. Questi brani non c'entrano con quelli da indovinare nello Squizz. */
export function Musica({ breve = false }: { breve?: boolean }) {
  const musica = useMusica()
  const { serata } = useSerata()
  const ora = useAdesso(1000)
  const { comanda, errore } = useComandoMusica()
  if (!musica || !serata) return null
  const { stato, tv, playlist } = musica
  const collegata = tv.visto_il ? ora - Date.parse(tv.visto_il) < 25_000 : false
  const modulo = trovaModulo(serata.modulo)

  return (
    <>
      <Gruppo titolo="Musica" className="regia-musica" spiega="Musica è Spotify, con la playlist dell'anno. Soundtrack è la musica originale di ogni attività. Tutte e due tacciono coi brani dello Squizz e con Fotten.">
        <div className="w98-incavo regia-brano">
          {stato.modo === 'soundtrack' ? <p>Soundtrack: <b>{modulo.nome}</b></p>
            : !collegata ? <p className="male">Spotify non è collegato alla TV</p>
            : tv.problema ? <p className="male">{tv.problema}</p>
              : tv.suona && tv.brano ? <p>Suona su Spotify: <a href={tv.link ?? undefined} target="_blank" rel="noreferrer">{tv.brano}</a></p>
                : <p>{modulo.musica === 'muta' ? 'In silenzio: il gioco in onda ha i suoi suoni' : 'In silenzio'}</p>}
        </div>
        <div className="regia-tre">
          {MODI.map(([modo, nome]) => <button key={modo} aria-pressed={stato.modo === modo} onClick={() => comanda({ modo })}>{nome}</button>)}
        </div>
        <Livello nome="Volume musica" valore={stato.volume} cambia={(volume) => comanda({ volume })} />
        {stato.modo === 'auto' && <button onClick={() => comanda({ salti: stato.salti + 1 })}>Salta brano</button>}
        <Errore testo={errore} />
      </Gruppo>
      <div className="regia-colonna regia-suoni">
        <Gruppo titolo="Suoni della TV" spiega="Gli effetti di ruota, asta, premi e risposte, e il volume di tutto ciò che esce dalla TV. Si regolano anche dall'altoparlante nella barra.">
          <Suoni stato={stato} comanda={comanda} />
        </Gruppo>
        {!breve && <Playlist playlist={playlist} anno={serata.anno} />}
      </div>
    </>
  )
}

function Playlist({ playlist, anno }: { playlist: Record<number, string>; anno: number | null }) {
  const [scelto, setScelto] = useState(anno ?? 0)
  const [link, setLink] = useState('')
  const [esito, setEsito] = useState<string | null>(null)
  async function salva(e: FormEvent) {
    e.preventDefault()
    const uri = uriSpotify(link)
    if (!uri) return setEsito('Incolla il link di una playlist di Spotify')
    const { error } = await supabase.from('musica_playlist').upsert({ anno: scelto, uri })
    setEsito(error ? 'Non salvata. Riprova.' : 'Salvata')
    if (!error) setLink('')
  }
  return (
    <details className="gruppo-chiuso">
      <summary>Impostazioni playlist: {Object.keys(playlist).length} su {ANNI.length + 1}</summary>
      <p className="nota">Tocca un anno e incolla il link della sua playlist di Spotify. Quella generale suona quando non c'è un anno, o se manca la sua.</p>
      <div className="regia-anni">
        {[0, ...ANNI].map((a) => <button key={a} className={a ? '' : 'intera'} aria-pressed={a === scelto} onClick={() => { setScelto(a); setEsito(null) }}><Luce di={playlist[a] ? 'verde' : 'spenta'} />{a || 'Generale'}</button>)}
      </div>
      <form className="riga" onSubmit={salva}>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder={`Link per ${scelto || 'quella generale'}`} aria-label="Link della playlist" />
        <button className="w98-principale">Salva</button>
      </form>
      {esito && <p role="status">{esito}</p>}
    </details>
  )
}
