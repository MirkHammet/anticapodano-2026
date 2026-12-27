import { useState, type FormEvent } from 'react'
import { supabase } from '../comune/supabase'
import { uriSpotify, useMusica, type MusicaStato } from '../comune/musica'
import { useSerata } from '../comune/serata'
import { useAdesso } from '../comune/orologio'
import { trovaModulo } from '../moduli/elenco'

const ANNI = Array.from({ length: 12 }, (_, i) => 1989 + i)

/** Sottofondo di Spotify. Questi brani non c'entrano con quelli da indovinare nello Squizz. */
export function Musica({ breve = false }: { breve?: boolean }) {
  const musica = useMusica()
  const { serata } = useSerata()
  const ora = useAdesso(1000)
  const [errore, setErrore] = useState<string | null>(null)
  if (!musica || !serata) return null
  const { stato, tv, playlist } = musica
  const collegata = tv.visto_il ? ora - Date.parse(tv.visto_il) < 25_000 : false
  const muta = trovaModulo(serata.modulo).musica === 'muta'

  const comanda = async (cambi: Partial<MusicaStato>) => {
    const { data, error } = await supabase.from('musica_stato').update(cambi).eq('id', 1).select('id')
    setErrore(error || !data?.length ? 'Comando non arrivato. Riprova.' : null)
  }
  const volume = (d: number) => comanda({ volume: Math.min(100, Math.max(0, stato.volume + d)) })

  return (
    <section className="riquadro">
      <h2 className="fascia"><span>MUSICA</span><span>volume {stato.volume}</span></h2>
      {!collegata ? <p className="rosso">Spotify non è collegato alla TV</p>
        : tv.problema ? <p className="rosso">{tv.problema}</p>
          : tv.suona && tv.brano ? <p>Suona su Spotify: <a className="verde" href={tv.link ?? undefined} target="_blank" rel="noreferrer">{tv.brano}</a></p>
            : <p>{muta ? 'In silenzio: il gioco in onda ha i suoi suoni' : 'In silenzio'}</p>}
      <div className="scelte">
        <button className={stato.modo === 'auto' ? 'tasto-giallo' : ''} aria-pressed={stato.modo === 'auto'} onClick={() => comanda({ modo: 'auto' })}>Musica</button>
        <button className={stato.modo === 'ferma' ? 'tasto-giallo' : ''} aria-pressed={stato.modo === 'ferma'} onClick={() => comanda({ modo: 'ferma' })}>Silenzio</button>
        <button onClick={() => comanda({ salti: stato.salti + 1 })}>Salta brano</button>
        <button aria-label="Abbassa il volume" onClick={() => volume(-10)}>-10</button>
        <button aria-label="Alza il volume" onClick={() => volume(10)}>+10</button>
      </div>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {!breve && <Playlist playlist={playlist} anno={serata.anno} />}
    </section>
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
    <details>
      <summary>Playlist degli anni: {Object.keys(playlist).length} su {ANNI.length + 1}</summary>
      <form className="punti-modulo" onSubmit={salva}>
        <select value={scelto} onChange={(e) => { setScelto(Number(e.target.value)); setEsito(null) }} aria-label="Anno della playlist">
          <option value={0}>{playlist[0] ? '✓ ' : ''}Senza anno, o se manca quella dell'anno</option>
          {ANNI.map((a) => <option key={a} value={a}>{playlist[a] ? '✓ ' : ''}{a}</option>)}
        </select>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link della playlist" aria-label="Link della playlist" />
        <button className="tasto-verde">Salva</button>
        {esito && <p role="status">{esito}</p>}
      </form>
    </details>
  )
}
