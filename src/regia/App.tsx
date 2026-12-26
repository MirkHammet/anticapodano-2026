import { useEffect, useState, type FormEvent } from 'react'
import { Attesa, Cancello, useSessione } from '../comune/sessione'
import { ProviderSerata, useClassifica, useSerata } from '../comune/serata'
import { adesso, cifre, mancano, useAdesso } from '../comune/orologio'
import { MEZZANOTTE } from '../comune/config'
import { Testata } from '../comune/Testata'
import { supabase } from '../comune/supabase'
import type { Serata } from '../comune/tipi'
import { MODULI, trovaModulo } from '../moduli/elenco'
import { PANNELLI_REGIA } from './registro'
import { Musica } from './Musica'

export default function App() {
  return (
    <Cancello soloStaff sottotitolo="Regia">
      <ProviderSerata><Regia /></ProviderSerata>
    </Cancello>
  )
}

type Comando = (cambi: Partial<Serata>) => Promise<void>

function Regia() {
  const { serata, collegato } = useSerata()
  const [errore, setErrore] = useState<string | null>(null)
  if (!serata) return <Attesa />

  const comanda: Comando = async (cambi) => {
    const { data, error } = await supabase.from('serata').update(cambi).eq('id', 1).select('id')
    setErrore(error || !data?.length ? 'Comando non arrivato. Riprova.' : null)
  }
  const Pannello = PANNELLI_REGIA[serata.modulo]
  return (
    <div className="regia">
      <Testata pagina={900} />
      {!collegato && <p className="avviso">Rete assente. Ci riprovo da solo...</p>}
      {errore && <p className="errore" role="alert">{errore}</p>}
      <div className="regia-griglia">
        <InOnda serata={serata} comanda={comanda} />
        {Pannello && <section className="riquadro"><Pannello /></section>}
        <Anno serata={serata} comanda={comanda} />
        <Musica />
        <Annuncio serata={serata} comanda={comanda} />
        <Mezzanotte serata={serata} comanda={comanda} />
        <Punti />
      </div>
    </div>
  )
}

function InOnda({ serata, comanda }: { serata: Serata; comanda: Comando }) {
  const tv = useTv()
  const ora = useAdesso(1000)
  const collegata = tv?.visto_il ? ora - Date.parse(tv.visto_il) < 25_000 : false
  const nomeTv = tv?.modulo === 'finale' ? 'Ultimo minuto' : trovaModulo(tv?.modulo ?? undefined).nome
  return (
    <section className="riquadro">
      <h2 className="fascia">IN ONDA</h2>
      <div className="scelte">
        {MODULI.map((m) => (
          <button key={m.id} className={m.id === serata.modulo ? 'tasto-giallo' : ''} aria-pressed={m.id === serata.modulo}
            onClick={() => comanda({ modulo: m.id })}>{m.nome}</button>
        ))}
      </div>
      <p className={collegata ? 'verde' : 'rosso'}>{collegata ? `In TV si vede: ${nomeTv}` : 'La TV non è collegata'}</p>
    </section>
  )
}

const ANNI = Array.from({ length: 12 }, (_, i) => 1989 + i)

function Anno({ serata, comanda }: { serata: Serata; comanda: Comando }) {
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>ANNO IN CORSO</span><span>{serata.anno ?? 'nessuno'}</span></h2>
      <div className="scelte">
        {ANNI.map((a) => (
          <button key={a} className={a === serata.anno ? 'tasto-giallo' : ''} aria-pressed={a === serata.anno}
            onClick={() => comanda({ anno: a === serata.anno ? null : a })}>{a}</button>
        ))}
      </div>
    </section>
  )
}

function useTv() {
  const [tv, setTv] = useState<{ modulo: string | null; visto_il: string | null } | null>(null)
  useEffect(() => {
    const carica = async () => {
      const { data } = await supabase.from('tv_stato').select('modulo, visto_il').eq('id', 1).maybeSingle()
      if (data) setTv(data)
    }
    carica()
    const canale = supabase.channel('tv-stato')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tv_stato' }, (p) => setTv(p.new as typeof tv))
      .subscribe()
    const t = window.setInterval(carica, 5_000)
    return () => {
      clearInterval(t)
      supabase.removeChannel(canale)
    }
  }, [])
  return tv
}

function Annuncio({ serata, comanda }: { serata: Serata; comanda: Comando }) {
  const [testo, setTesto] = useState('')
  const ora = useAdesso(1000)
  const inCorso = serata.annuncio && serata.annuncio_scade_il && Date.parse(serata.annuncio_scade_il) > ora
  const manda = (t: string) => comanda({ annuncio: t, annuncio_scade_il: new Date(adesso() + 60_000).toISOString() })
  return (
    <section className="riquadro">
      <h2 className="fascia">ANNUNCIO IN TV</h2>
      <form className="riga" onSubmit={(e) => { e.preventDefault(); if (testo.trim()) manda(testo.trim()); setTesto('') }}>
        <input value={testo} onChange={(e) => setTesto(e.target.value)} maxLength={80} placeholder="Resta un minuto" aria-label="Testo dell'annuncio" />
        <button className="tasto-verde">Manda</button>
      </form>
      <div className="scelte">
        {['A TAVOLA!', 'TUTTI ALLA TV', 'PAUSA SIGARETTA'].map((t) => <button key={t} onClick={() => manda(t)}>{t}</button>)}
      </div>
      {inCorso && <p>In TV: <span className="giallo">{serata.annuncio}</span> <button className="piccolo" onClick={() => comanda({ annuncio: null, annuncio_scade_il: null })}>Togli</button></p>}
    </section>
  )
}

const PROMEMORIA = [240, 180, 120, 90, 60, 30, 10, 5]
const etichetta = (m: number) => (m % 60 === 0 ? `${m / 60} h` : m > 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m} min`)

function Mezzanotte({ serata, comanda }: { serata: Serata; comanda: Comando }) {
  const ora = useAdesso()
  const m = mancano(serata.mezzanotte, ora)
  const vera = Date.parse(serata.mezzanotte) === Date.parse(MEZZANOTTE)
  const cambia = (minuti: number) => comanda({
    promemoria_min: serata.promemoria_min.includes(minuti)
      ? serata.promemoria_min.filter((x) => x !== minuti)
      : [...serata.promemoria_min, minuti].sort((a, b) => b - a),
  })
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>MEZZANOTTE</span><span>{m.giorni ? `${m.giorni}g ` : ''}{cifre(m)}</span></h2>
      <p>Promemoria in TV, quando mancano:</p>
      <div className="scelte">
        {PROMEMORIA.map((p) => {
          const acceso = serata.promemoria_min.includes(p)
          return <button key={p} className={acceso ? 'tasto-giallo' : ''} aria-pressed={acceso} onClick={() => cambia(p)}>{etichetta(p)}</button>
        })}
      </div>
      <label className="spunta">
        <input type="checkbox" checked={serata.finale_attivo} onChange={(e) => comanda({ finale_attivo: e.target.checked })} />
        L'ultimo minuto prende da solo TV e telefoni
      </label>
      {vera
        ? <button onClick={() => comanda({ mezzanotte: new Date(adesso() + 30_000).toISOString() })}>Prova: mezzanotte tra 30 secondi</button>
        : <><p className="rosso">Orario di prova attivo</p><button className="tasto-rosso" onClick={() => comanda({ mezzanotte: MEZZANOTTE })}>Rimetti la mezzanotte vera</button></>}
    </section>
  )
}

type Movimento = { id: number; punti: number; motivo: string; profili: { nome: string } | null }

function Punti() {
  const { profilo } = useSessione()
  const righe = useClassifica()
  const [chi, setChi] = useState('')
  const [quanti, setQuanti] = useState(5)
  const [motivo, setMotivo] = useState('')
  const [ultimi, setUltimi] = useState<Movimento[]>([])
  const [errore, setErrore] = useState<string | null>(null)

  const carica = async () => {
    const { data } = await supabase.from('punti').select('id, punti, motivo, profili!punti_profilo_id_fkey(nome)')
      .eq('gioco', 'regia').order('id', { ascending: false }).limit(3)
    if (data) setUltimi(data as unknown as Movimento[])
  }
  useEffect(() => { carica() }, [righe])

  async function assegna(e: FormEvent) {
    e.preventDefault()
    if (!chi || !quanti) return setErrore('Scegli la persona e quanti punti')
    const { error } = await supabase.from('punti').insert({
      profilo_id: chi, punti: quanti, gioco: 'regia', motivo: motivo.trim() || 'Decisione della regia', assegnato_da: profilo!.id,
    })
    setErrore(error ? 'Punti non assegnati. Riprova.' : null)
    if (!error) { setMotivo(''); carica() }
  }
  async function annulla(id: number) {
    const { error } = await supabase.from('punti').delete().eq('id', id)
    setErrore(error ? 'Punti non annullati. Riprova.' : null)
    carica()
  }

  return (
    <section className="riquadro">
      <h2 className="fascia"><span>PUNTI</span><span>{righe?.length ?? 0} iscritti</span></h2>
      <form className="punti-modulo" onSubmit={assegna}>
        <select value={chi} onChange={(e) => setChi(e.target.value)} aria-label="Persona">
          <option value="">Chi?</option>
          {[...(righe ?? [])].sort((a, b) => a.nome.localeCompare(b.nome)).map((r) => <option key={r.profilo_id} value={r.profilo_id}>{r.nome}</option>)}
        </select>
        <div className="riga">
          <button type="button" onClick={() => setQuanti((q) => q - 5)}>-5</button>
          <span className="giallo quanti">{quanti}</span>
          <button type="button" onClick={() => setQuanti((q) => q + 5)}>+5</button>
        </div>
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="Motivo, se vuoi" aria-label="Motivo" />
        <button className="tasto-verde">Assegna</button>
      </form>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <ul className="movimenti">
        {ultimi.map((u) => (
          <li key={u.id}><span>{u.profili?.nome} {u.punti > 0 ? '+' : ''}{u.punti} · {u.motivo}</span><button className="piccolo" onClick={() => annulla(u.id)}>Annulla</button></li>
        ))}
      </ul>
    </section>
  )
}
