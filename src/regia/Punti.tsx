import { useState } from 'react'
import { useSessione } from '../comune/sessione'
import { useClassifica } from '../comune/serata'
import { supabase } from '../comune/supabase'
import { useDiretta } from '../comune/diretta'

type Movimento = { id: number; punti: number; motivo: string; gioco: string; profilo_id: string; profili: { nome: string } | null }
const RAPIDI = [-5, -3, -1, 1, 3, 5]

/** Correzione libera: una o più persone, qualsiasi cifra, oppure il totale giusto e i conti li fa l'app. */
export function Punti() {
  const { profilo } = useSessione()
  const righe = useClassifica()
  const [chi, setChi] = useState<string[]>([])
  const [cifra, setCifra] = useState('')
  const [totale, setTotale] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [quanti, setQuanti] = useState(6)
  const [errore, setErrore] = useState<string | null>(null)
  const [movimenti, ricarica] = useDiretta(['punti'], async () => {
    const { data } = await supabase.from('punti').select('id, punti, motivo, gioco, profilo_id, profili!punti_profilo_id_fkey(nome)').order('id', { ascending: false }).limit(200)
    return data as unknown as Movimento[] | null
  }, 10_000)
  if (!righe) return null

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
    <section className="riquadro">
      <h2 className="fascia"><span>PUNTI</span><span>{righe.length} giocatori</span></h2>
      <div className="punti-persone">
        {righe.map((r) => {
          const preso = chi.includes(r.profilo_id)
          return <button key={r.profilo_id} className={preso ? 'tasto-giallo' : ''} aria-pressed={preso}
            onClick={() => setChi(preso ? chi.filter((x) => x !== r.profilo_id) : [...chi, r.profilo_id])}><span>{r.nome}</span><span>{r.totale}</span></button>
        })}
      </div>
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="Motivo, se vuoi" aria-label="Motivo" />
      <div className="scelte">
        {RAPIDI.map((x) => <button key={x} disabled={!chi.length} onClick={() => assegna(x, false)}>{x > 0 ? '+' : ''}{x}</button>)}
      </div>
      <form className="riga" onSubmit={(e) => { e.preventDefault(); if (cifra !== '' && Number.isInteger(n) && Math.abs(n) <= 1000) assegna(n, totale) }}>
        <input type="number" value={cifra} onChange={(e) => setCifra(e.target.value)} min={-1000} max={1000} step={1} placeholder="Altra cifra" aria-label="Quanti punti" />
        <label className="spunta"><input type="checkbox" checked={totale} onChange={(e) => setTotale(e.target.checked)} />È il totale giusto</label>
        <button className="tasto-verde" disabled={!chi.length || cifra === ''}>{totale ? 'Correggi' : 'Assegna'}</button>
      </form>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <ul className="movimenti">
        {visti.slice(0, quanti).map((u) => (
          <li key={u.id}><span>{u.profili?.nome} {u.punti > 0 ? '+' : ''}{u.punti} · {u.motivo}</span><button className="piccolo" onClick={() => annulla(u)}>{u.gioco === 'regia' ? 'Annulla' : 'Compensa'}</button></li>
        ))}
      </ul>
      {visti.length > quanti && <button className="discreto" onClick={() => setQuanti(quanti + 20)}>Altri movimenti</button>}
    </section>
  )
}
