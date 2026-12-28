import { useState } from 'react'
import { chiama } from '../../comune/diretta'
import { usePersone } from '../../comune/persone'
import { album, chiaveImmagine, useImmagini, useMieiGadget, type Pallina } from './motore'
import './gadget.css'

const ATTESA_MS = 2_500

export default function Ospite() {
  const m = useMieiGadget()
  const { nome } = usePersone()
  const immagini = useImmagini()
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [aperta, setAperta] = useState<number | null>(null)
  const [svelata, setSvelata] = useState(false)
  const [mia, setMia] = useState('')
  const [sua, setSua] = useState('')
  if (!m) return <p className="ciano">Attendere, prego...</p>
  // Finché il gacha si sta aprendo, niente in pagina deve tradire cosa c'è dentro: né il nome, né l'album, né che è foil.
  const siApre = aperta !== null && !svelata
  const g = siApre ? { ...m.g, palline: m.g.palline.filter((p) => p.id !== aperta) } : m.g
  const chiuse = siApre ? m.chiuse.filter((p) => p.id !== aperta) : m.chiuse
  const aperte = siApre ? m.aperte.filter((p) => p.id !== aperta) : m.aperte
  const manda = async (funzione: string, valori: Record<string, unknown>) => {
    setInvio(true)
    const e = await chiama(funzione, valori)
    setErrore(e)
    setInvio(false)
    g.ricarica()
    return !e
  }
  const scambio = (azione: string, valori: Record<string, unknown>) => manda('scambio', { azione, valori })
  const uscita = aperte.find((p) => p.id === aperta)
  const caselle = album(g, m.io)
  const trovati = caselle.filter((c) => c.normali + c.oro > 0).length
  // Prima i doppioni: sono quelli che si scambiano volentieri.
  const quanti = (p: Pallina) => aperte.filter((x) => x.gadget_id === p.gadget_id && x.oro === p.oro).length
  const daDare = [...aperte].sort((a, b) => quanti(b) - quanti(a) || a.gadget_id! - b.gadget_id!)
  const altrui = g.palline.filter((p) => p.profilo_id !== m.io && p.aperta_il)
    .sort((a, b) => nome(a.profilo_id).localeCompare(nome(b.profilo_id)) || a.gadget_id! - b.gadget_id!)

  return (
    <section className="gadget">
      <h2 className="fascia"><span>GACHA</span><span>{trovati} su {caselle.length}</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {uscita && (
        <div className={uscita.oro ? 'ga-uscita ga-oro' : 'ga-uscita'} key={uscita.id} role="status">
          <p>È uscito</p>
          {immagini[chiaveImmagine(uscita.gadget_id, uscita.oro)] && <img src={immagini[chiaveImmagine(uscita.gadget_id, uscita.oro)]} alt="" />}
          <p className="giallo ga-nome">{g.gadget.find((x) => x.id === uscita.gadget_id)?.nome}</p>
          {uscita.oro && <p className="ga-foil">FOIL! UNICO AL MONDO!</p>}
          {quanti(uscita) > 1 && <p className="ciano">Doppione: buono da scambiare</p>}
        </div>
      )}
      {siApre && <div className="ga-uscita" role="status"><p className="giallo ga-nome">Si apre...</p></div>}
      {!siApre && chiuse.length > 0 && (
        <div className="ga-chiuse">
          <p>{chiuse.length === 1 ? 'Hai un gacha da aprire' : `Hai ${chiuse.length} gacha da aprire`}</p>
          <p className="ciano">{chiuse[0].motivo}</p>
          <button className="tasto-verde" disabled={invio} onClick={async () => {
            const id = chiuse[0].id
            setSvelata(false)
            setAperta(id)
            if (await manda('pallina_apri', { pallina: id })) window.setTimeout(() => setSvelata(true), ATTESA_MS)
            else setAperta(null)
          }}>Apri il gacha</button>
        </div>
      )}
      {m.ricevute.map((s) => (
        <div className="ga-chiuse" key={s.id}>
          <p>{nome(s.da)} ti dà <span className="giallo">{g.pezzo(s.da_pallina)}</span> e vuole <span className="giallo">{g.pezzo(s.a_pallina)}</span></p>
          <div className="riga">
            <button className="tasto-verde" disabled={invio} onClick={() => scambio('accetta', { scambio: s.id })}>Scambio!</button>
            <button disabled={invio} onClick={() => scambio('rifiuta', { scambio: s.id })} className="ga-rifiuta">Mavvattanaffanculo<small>per cortesia</small></button>
          </div>
        </div>
      ))}
      {aperte.length === 0 && chiuse.length === 0 && <p>Ancora niente. I gacha si vincono con i giochi della serata, e quello che esce è tutta fortuna.</p>}
      <ul className="ga-album">
        {caselle.map((c) => (
          <li key={c.gadget.id} className={c.oro ? 'ga-oro' : c.normali ? 'ga-preso' : ''}>
            {immagini[c.gadget.id] && <img src={immagini[chiaveImmagine(c.gadget.id, c.oro > 0)]} alt="" />}
            <span>{c.gadget.etichetta}{c.antinatale && <small className="ciano"> dall'Antinatale</small>}</span>
            <span>{c.normali + c.oro === 0 ? 'manca' : [c.normali && `x${c.normali}`, c.oro && `foil x${c.oro}`].filter(Boolean).join(', ')}</span>
          </li>
        ))}
      </ul>
      {aperte.length > 0 && altrui.length > 0 && (
        <form className="ga-scambia" onSubmit={async (e) => {
          e.preventDefault()
          if (await scambio('proponi', { mia: Number(mia), sua: Number(sua) })) { setMia(''); setSua('') }
        }}>
          <h2 className="fascia"><span>SCAMBIA</span></h2>
          <select value={mia} onChange={(e) => setMia(e.target.value)} aria-label="Cosa dai">
            <option value="">Io ti do...</option>
            {daDare.map((p) => <option key={p.id} value={p.id}>{g.pezzo(p.id)}{quanti(p) > 1 ? ' (doppione)' : ''}</option>)}
          </select>
          <select value={sua} onChange={(e) => setSua(e.target.value)} aria-label="Cosa vuoi">
            <option value="">Tu mi dai...</option>
            {altrui.map((p) => <option key={p.id} value={p.id}>{nome(p.profilo_id)}: {g.pezzo(p.id)}</option>)}
          </select>
          <button className="tasto-verde" disabled={invio || !mia || !sua}>Proponi</button>
        </form>
      )}
      {m.mandate.map((s) => (
        <p key={s.id} className="riga"><span>In attesa di {nome(s.a)}: {g.pezzo(s.da_pallina)} per {g.pezzo(s.a_pallina)}</span>
          <button disabled={invio} onClick={() => scambio('ritira', { scambio: s.id })}>Ritira</button></p>
      ))}
    </section>
  )
}
