import { useState, type FormEvent } from 'react'
import { supabase } from '../comune/supabase'
import { uriSpotify, useMusica, type MusicaStato } from '../comune/musica'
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
  }
  return { comanda, errore }
}

/** Sottofondo di Spotify. Questi brani non c'entrano con quelli da indovinare nello Squizz. */
export function Musica({ breve = false }: { breve?: boolean }) {
  const musica = useMusica()
  const { serata } = useSerata()
  const ora = useAdesso(1000)
  const { comanda, errore } = useComandoMusica()
  if (!musica || !serata) return null
  const { stato, tv, playlist } = musica
  const collegata = tv.visto_il ? ora - Date.parse(tv.visto_il) < 25_000 : false
  const muta = trovaModulo(serata.modulo).musica === 'muta'
  const volume = (d: number) => comanda({ volume: Math.min(100, Math.max(0, stato.volume + d)) })

  return (
    <>
      <Gruppo titolo="Musica" className="regia-musica" spiega="Il sottofondo esce dal Mac e segue l'anno in corso. Con lo Squizz tace da solo e riparte alla fine. Chi usa l'app di Spotify ha la precedenza.">
        <div className="w98-incavo regia-brano">
          {!collegata ? <p className="male">Spotify non è collegato alla TV</p>
            : tv.problema ? <p className="male">{tv.problema}</p>
              : tv.suona && tv.brano ? <p>Suona su Spotify: <a href={tv.link ?? undefined} target="_blank" rel="noreferrer">{tv.brano}</a></p>
                : <p>{muta ? 'In silenzio: il gioco in onda ha i suoi suoni' : 'In silenzio'}</p>}
        </div>
        <div className="regia-tre">
          <button aria-pressed={stato.modo === 'auto'} onClick={() => comanda({ modo: 'auto' })}>Musica</button>
          <button aria-pressed={stato.modo === 'ferma'} onClick={() => comanda({ modo: 'ferma' })}>Silenzio</button>
          <button onClick={() => comanda({ salti: stato.salti + 1 })}>Salta brano</button>
        </div>
        <div className="riga regia-volume">
          <span>Volume</span>
          <button aria-label="Abbassa il volume" onClick={() => volume(-10)}>-10</button>
          <div className="regia-livello" role="img" aria-label={`Volume ${stato.volume}`}><Blocchi resta={stato.volume / 100} quanti={10} /></div>
          <button aria-label="Alza il volume" onClick={() => volume(10)}>+10</button>
          <b>{stato.volume}</b>
        </div>
        <Errore testo={errore} />
      </Gruppo>
      {!breve && <Playlist playlist={playlist} anno={serata.anno} />}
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
