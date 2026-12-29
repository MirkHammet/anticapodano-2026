import { useEffect, useState, type FormEvent } from 'react'
import { chiama } from '../../comune/diretta'
import { useSessione } from '../../comune/sessione'
import { supabase } from '../../comune/supabase'
import { round, useAccesso, useTorneo, type Accesso, type Come, type Incontro, type Torneo } from './motore'
import './fotten.css'

export default function Ospite() {
  const t = useTorneo()
  const accesso = useAccesso()
  const { profilo } = useSessione()
  const [errore, setErrore] = useState<string | null>(null)
  /** Chi esce dal controller non se lo ritrova davanti finché non lo riapre, o finché non tocca di nuovo a lui. */
  const [chiuso, setChiuso] = useState<string | null>(null)
  const [libero, setLibero] = useState(false)
  const libera = !!t?.stato.libera
  useEffect(() => { if (!libera) setLibero(false) }, [libera])
  if (!t || !profilo) return <section className="ft"><p>Attendere, prego...</p></section>

  const io = profilo.id
  const { attuale, stato, nome } = t
  const mio = attuale && [attuale.a, attuale.b].includes(io) ? attuale : null
  const altro = mio && (mio.a === io ? mio.b : mio.a)
  const pronto = mio && (mio.a === io ? mio.pronto_a : mio.pronto_b)
  const altroPronto = mio && (mio.a === io ? mio.pronto_b : mio.pronto_a)
  const inGioco = stato.fase === 'gioco'
  const turno = mio ? `${mio.id}.${mio.tentativo}` : null
  const rispondi = async (come: Come) => {
    setChiuso(null)
    setErrore(await chiama('fotten_pronto', { incontro: mio!.id, come }))
    t.ricarica()
  }

  if ((libera && libero) || (pronto === 'telefono' && chiuso !== turno)) {
    const esci = () => { setLibero(false); setChiuso(turno) }
    return <Controller accesso={accesso} stanza={stato.stanza} testo={libera ? 'Partita libera' : inGioco ? `Contro ${nome(altro)}` : `Aspettiamo ${nome(altro)}`} esci={esci} />
  }
  const miei = t.incontri.filter((i) => i.stato !== 'saltato' && [i.a, i.b].includes(io))
  const prossimo = miei.find((i) => i.stato === 'da_fare')
  const tra = prossimo && attuale ? t.daFare.findIndex((i) => i.id === prossimo.id) : -1
  return (
    <section className="ft">
      <h2 className="ft-titolo">Fotten<small>il torneo</small></h2>
      {libera ? (
        <div className="ft-chiamata">
          <h3>Partita libera</h3>
          <p className="ft-contro">Prendi il controller vero e guarda la TV.</p>
          <p>Entra chi vuole. Non dà punti, solo mazzate.</p>
          <Beta testo="Gioca col telefono" fai={() => setLibero(true)} />
        </div>
      ) : mio ? (
        <div className="ft-chiamata">
          <h3>{inGioco ? 'Si combatte' : 'Tocca a te'}</h3>
          <p className="ft-contro">contro <b>{nome(altro)}</b></p>
          {pronto === 'telefono' ? <>
            <button className="ft-si" onClick={() => rispondi('telefono')}>Riapri il controller sul telefono</button>
            <button onClick={() => rispondi('controller')}>Uso il controller vero</button>
          </> : <>
            <p>{pronto && !inGioco ? (altroPronto ? 'Si parte!' : `Prendi il controller vero. Aspettiamo ${nome(altro)}.`) : inGioco ? 'Prendi il controller vero e guarda la TV.' : 'Si gioca col controller vero, davanti alla TV.'}</p>
            {!pronto && <button className="ft-si ft-grande" onClick={() => rispondi('controller')}>Sono pronto</button>}
            <Beta testo="Usa il telefono" fai={() => rispondi('telefono')} />
          </>}
        </div>
      ) : t.finito ? (
        <div className="ft-chiamata"><h3>{t.primi.length === 1 ? (t.primi[0].id === io ? 'Hai vinto tu!' : `Vince ${t.primi[0].nome}`) : 'Pari merito'}</h3><p>{t.primi.length > 1 ? `${t.primi.map((p) => p.nome).join(' e ')}: ci vuole lo spareggio.` : 'Il torneo è finito.'}</p></div>
      ) : attuale ? (
        <div className="ft-ora">
          <p>{inGioco ? 'Adesso' : 'Prossimi'}: <b>{nome(attuale.a)}</b> contro <b>{nome(attuale.b)}</b></p>
          <p>{!prossimo ? (miei.length ? 'Tu hai finito.' : 'Tu non sei nel torneo. Dillo a chi tiene la regia.') : tra === 1 ? `Poi tocca a te, contro ${nome(prossimo.a === io ? prossimo.b : prossimo.a)}.` : `Tu giochi tra ${tra} incontri, contro ${nome(prossimo.a === io ? prossimo.b : prossimo.a)}.`}</p>
        </div>
      ) : <div className="ft-ora"><p>Il calendario non c'è ancora.</p></div>}
      {errore && <p className="ft-errore" role="alert">{errore}</p>}
      {t.righe.length > 0 && <Classifica t={t} io={io} />}
      {miei.length > 0 && <Miei t={t} io={io} miei={miei} />}
      <Sigla io={io} />
    </section>
  )
}

/** Il telefono come controller: c'è, ma in piccolo e segnato come funzione beta. */
const Beta = ({ testo, fai }: { testo: string; fai: () => void }) => <p className="ft-beta"><span>Niente controller?</span><button onClick={fai}>{testo} <em>beta</em></button></p>

function Classifica({ t, io }: { t: Torneo; io: string }) {
  return (
    <table className="ft-classifica">
      <thead><tr><th aria-label="Posto" /><th aria-label="Nome" /><th>Fatti</th><th>Vinti</th><th>Punti</th></tr></thead>
      <tbody>{t.righe.map((r) => <tr key={r.id} className={r.id === io ? 'io' : ''}><td>{r.posto}</td><td>{r.nome}</td><td>{r.giocate}/{r.totali}</td><td>{r.vinte}</td><td><b>{r.punti}</b></td></tr>)}</tbody>
    </table>
  )
}

function Miei({ t, io, miei }: { t: Torneo; io: string; miei: Incontro[] }) {
  const com = (i: Incontro) => i.stato === 'da_fare' ? 'da fare' : `${i.vincitore === io ? 'vinto' : i.vincitore ? 'perso' : 'pari'} ${round(i, io)}`
  return (
    <div className="ft-miei">
      <h3>I tuoi incontri</h3>
      <ul>{miei.map((i) => <li key={i.id} className={i.stato === 'da_fare' ? '' : i.vincitore === io ? 'vinto' : i.vincitore ? 'perso' : ''}><span>{t.nome(i.a === io ? i.b : i.a)}</span><b>{com(i)}</b></li>)}</ul>
    </div>
  )
}

/** Il nome corto sulle barre del gioco. */
function Sigla({ io }: { io: string }) {
  const [sigla, setSigla] = useState<string | null>(null)
  const [scrive, setScrive] = useState<string | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  useEffect(() => { supabase.from('profili').select('sigla').eq('id', io).maybeSingle().then(({ data }) => { if (data) setSigla(data.sigla) }) }, [io])
  if (!sigla) return null
  const salva = async (e: FormEvent) => {
    e.preventDefault()
    const nuova = scrive!.trim().toUpperCase()
    const no = await chiama('sigla_salva', { chi: io, nuova })
    setErrore(no)
    if (!no) { setSigla(nuova); setScrive(null) }
  }
  return (
    <div className="ft-sigla">
      {scrive === null ? <><p>In gioco ti chiami <b>{sigla}</b></p><button onClick={() => setScrive(sigla)}>Cambia</button></>
        : <form onSubmit={salva}><input value={scrive} onChange={(e) => setScrive(e.target.value.toUpperCase())} maxLength={8} aria-label="Nome in gioco" autoCapitalize="characters" autoComplete="off" /><button className="ft-si">Salva</button></form>}
      {errore && <p className="ft-errore" role="alert">{errore}</p>}
    </div>
  )
}

/** Il controller del gioco a tutto schermo, sempre in orizzontale anche se il telefono resta dritto. */
function Controller({ accesso, stanza, testo, esci }: { accesso: Accesso | null; stanza: string | null; testo: string; esci: () => void }) {
  useEffect(() => {
    // Riesce solo nell'app installata; altrove ci pensa il CSS.
    const giro = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
    giro?.lock?.('landscape').catch(() => undefined)
    return () => { try { giro?.unlock() } catch { /* non c'era */ } }
  }, [])
  const url = accesso?.indirizzo && stanza ? new URL(`pad.html?room=${stanza}#pad=${accesso.pad}`, accesso.indirizzo).href : null
  return (
    <div className="ft-pad">
      <div>
        <header><span>{testo}</span><button onClick={esci}>Esci</button></header>
        {url ? <iframe key={url} src={url} title="Controller di Fotten" allow="screen-wake-lock" />
          : <p>{accesso && !accesso.indirizzo ? 'Il controller sul telefono stasera non c\'è: prendi quello vero.' : 'Il controller arriva appena la TV è pronta...'}</p>}
      </div>
    </div>
  )
}
