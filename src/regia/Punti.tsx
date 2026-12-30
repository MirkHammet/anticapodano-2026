import { useState } from 'react'
import { useSessione } from '../comune/sessione'
import { useClassifica } from '../comune/serata'
import { supabase } from '../comune/supabase'
import { useDiretta, useFonte } from '../comune/diretta'
import { movimenti as lireDiTutti } from '../comune/lire'
import { usePersone } from '../comune/persone'
import { migliaia } from '../moduli/squizz/motore'
import { Attendi, Errore, Gruppo } from './Pezzi'

type Movimento = { id: number; punti: number; motivo: string; gioco: string; profilo_id: string; profili: { nome: string } | null }
const RAPIDI = [-10, -5, -3, -1, 1, 3, 5, 10]

/** Correzione libera: una o più persone, qualsiasi cifra, oppure il totale giusto e i conti li fa l'app. */
export function Punti() {
  const { profilo } = useSessione()
  const righe = useClassifica()
  const [chi, setChi] = useState<string[]>([])
  const [cifra, setCifra] = useState('')
  const [totale, setTotale] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [quanti, setQuanti] = useState(10)
  const [lire, setLire] = useState(false)
  const { nome } = usePersone()
  const soldi = (useFonte(lireDiTutti)[0] ?? []).filter((m) => !chi.length || chi.includes(m.chi))
  const [errore, setErrore] = useState<string | null>(null)
  const [movimenti, ricarica] = useDiretta(['punti'], async () => {
    const { data } = await supabase.from('punti').select('id, punti, motivo, gioco, profilo_id, profili!punti_profilo_id_fkey(nome)').order('id', { ascending: false }).limit(200)
    return data as unknown as Movimento[] | null
  }, 10_000)
  if (!righe) return <Attendi />

  async function assegna(n: number, comeTotale: boolean) {
    if (!chi.length) return setErrore('Tocca prima chi riceve i punti')
    const nuove = righe!.filter((r) => chi.includes(r.profilo_id)).map((r) => ({
      profilo_id: r.profilo_id, punti: comeTotale ? n - r.totale : n, gioco: 'regia', motivo: motivo.trim() || 'Decisione della regia', assegnato_da: profilo!.id,
    })).filter((r) => r.punti !== 0)
    const { error } = nuove.length ? await supabase.from('punti').insert(nuove) : { error: null }
    setErrore(error ? 'Punti non assegnati. Riprova.' : null)
    if (error) return
    setMotivo(''); setCifra(''); setChi([]); setTotale(false)
    ricarica()
  }
  async function annulla(m: Movimento) {
    // I punti dei giochi li ricalcolano i giochi: qui si compensano, quelli dati a mano si tolgono davvero.
    const { error } = m.gioco === 'regia'
      ? await supabase.from('punti').delete().eq('id', m.id)
      : await supabase.from('punti').insert({ profilo_id: m.profilo_id, punti: -m.punti, gioco: 'regia', motivo: `Tolto: ${m.motivo}`.slice(0, 120), assegnato_da: profilo!.id })
    setErrore(error ? 'Punti non annullati. Riprova.' : null)
    ricarica()
  }
  const visti = (movimenti ?? []).filter((m) => !chi.length || chi.includes(m.profilo_id))
  const n = Number(cifra)
  return (
    <>
      <Errore testo={errore} />
      <Gruppo titolo="A chi e quanti" className="regia-punti" spiega="Tocca una o più persone, poi quanti punti. Per correggere un totale scrivi la cifra e segna che è quello giusto.">
        <div className="regia-persone punti-persone">
          {righe.map((r) => {
            const preso = chi.includes(r.profilo_id)
            return <button key={r.profilo_id} aria-pressed={preso}
              onClick={() => setChi(preso ? chi.filter((x) => x !== r.profilo_id) : [...chi, r.profilo_id])}><span>{r.nome}</span><span>{r.totale}</span></button>
          })}
        </div>
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="Motivo, se vuoi" aria-label="Motivo" />
        <div className="regia-rapidi">
          {RAPIDI.map((x) => <button key={x} disabled={!chi.length} onClick={() => assegna(x, false)}>{x > 0 ? '+' : ''}{x}</button>)}
        </div>
        <form className="riga" onSubmit={(e) => { e.preventDefault(); if (cifra !== '' && Number.isInteger(n) && Math.abs(n) <= 1000) assegna(n, totale) }}>
          <input type="number" value={cifra} onChange={(e) => setCifra(e.target.value)} min={-1000} max={1000} step={1} placeholder="Cifra" aria-label="Quanti punti" />
          <label className="spunta"><input type="checkbox" checked={totale} onChange={(e) => setTotale(e.target.checked)} />È il totale giusto</label>
          <button className="w98-principale" disabled={!chi.length || cifra === ''}>{totale ? 'Correggi' : 'Assegna'}</button>
        </form>
      </Gruppo>
      <Gruppo className="riempie" titolo={chi.length ? 'Registro di chi hai scelto' : 'Registro'} spiega="I punti dati a mano si annullano. Quelli dei giochi si compensano con una riga contraria, così il gioco non li rimette.">
        <div className="regia-due"><button aria-pressed={!lire} onClick={() => setLire(false)}>Punti</button><button aria-pressed={lire} onClick={() => setLire(true)}>Lire</button></div>
        {lire ? <ul className="regia-lista stretta scorre">
          {soldi.slice(0, quanti).map((m, i) => <li key={`${m.chi} ${m.da} ${i}`}><span className="cresce"><b>{nome(m.chi)} {m.lire < 0 ? '-' : '+'}{migliaia(Math.abs(m.lire))}</b> {m.motivo}</span></li>)}
          {!soldi.length && <li>Ancora niente: tutti partono da 100.000.</li>}
        </ul> : <ul className="regia-lista scorre">
          {visti.slice(0, quanti).map((u) => (
            <li key={u.id}><span className="cresce"><b>{u.profili?.nome} {u.punti > 0 ? '+' : ''}{u.punti}</b> {u.motivo}</span><button onClick={() => annulla(u)}>{u.gioco === 'regia' ? 'Annulla' : 'Compensa'}</button></li>
          ))}
          {!visti.length && <li>Ancora niente.</li>}
        </ul>}
        {(lire ? soldi : visti).length > quanti && <button onClick={() => setQuanti(quanti + 20)}>Altri movimenti</button>}
      </Gruppo>
    </>
  )
}
