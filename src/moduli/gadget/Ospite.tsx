import { useState } from 'react'
import { chiama } from '../../comune/diretta'
import { useFacce } from '../../comune/facce'
import { oraItaliana } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { Cromo } from '../../comune/ps1/Ps1'
import { Figurina } from './Figurina'
import { MACCHINA_MS, Macchina } from './Macchina'
import { Palla } from './Palla'
import { album, chiaveImmagine, useImmagini, useMieiGadget, type Pallina } from './motore'
import './gadget.css'

const ATTESA_MS = MACCHINA_MS + 2_000
type Vista = 'uscita' | 'album' | 'scambia' | 'regala'

export default function Ospite() {
  const m = useMieiGadget()
  const { nome, persone } = usePersone()
  const facce = useFacce()
  const immagini = useImmagini()
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [aperta, setAperta] = useState<number | null>(null)
  const [esce, setEsce] = useState(false)
  const [pronta, setPronta] = useState(false)
  const [vista, setVista] = useState<Vista>('album')
  const [rimandati, setRimandati] = useState<number[]>([])
  // Modello e versione voluti, chi ce l'ha, e la mia pallina da dare.
  const [voglio, setVoglio] = useState<string | null>(null)
  const [da, setDa] = useState<string | null>(null)
  const [mia, setMia] = useState<number | null>(null)
  const [aChi, setAChi] = useState<string | null>(null)
  const [sicuro, setSicuro] = useState(false)
  if (!m) return <section className="ps1 ps1-telefono ga-apre"><p>Attendere, prego...</p></section>
  // Finché il gacha si sta aprendo, niente in pagina deve tradire cosa c'è dentro: né il nome, né l'album, né che è foil.
  // Prima la TV, poi il telefono: `palline` lo dà per aperto quando la TV l'ha mostrato, o dopo un po' se la TV tace.
  if (aperta !== null && !(pronta && m.g.palline.some((p) => p.id === aperta && p.aperta_il))) {
    const colore = m.g.colore(m.g.consegnate.find((p) => p.id === aperta)?.gadget_id)
    return <section className="ps1 ps1-telefono ga-apre" role="status"><Cromo k="s" come="h2">La macchina dei gacha</Cromo>{esce ? <Palla trema colore={colore} /> : <div className="ga-posto"><Macchina colore={colore} /></div>}<Cromo>{pronta ? 'Guarda la TV!' : 'Si apre...'}</Cromo></section>
  }
  const { g, chiuse, aperte, io, inCoda } = m
  const manda = async (funzione: string, valori: Record<string, unknown>) => {
    setInvio(true)
    const e = await chiama(funzione, valori)
    setErrore(e)
    setInvio(false)
    g.ricarica()
    return !e
  }
  const scambio = (azione: string, valori: Record<string, unknown>) => manda('scambio', { azione, valori })
  const apri = async () => {
    setEsce(false)
    setPronta(false)
    setAperta(chiuse[0].id)
    if (await manda('pallina_apri', { pallina: chiuse[0].id })) {
      window.setTimeout(() => setEsce(true), MACCHINA_MS)
      window.setTimeout(() => { setPronta(true); setVista('uscita') }, ATTESA_MS)
    } else setAperta(null)
  }
  const modello = (p?: Pallina) => g.gadget.find((x) => x.id === p?.gadget_id)
  const chiave = (p: Pallina) => chiaveImmagine(p.gadget_id, p.oro)
  const quanti = (p: Pallina) => aperte.filter((x) => chiave(x) === chiave(p)).length
  const figurina = (p: Pallina | undefined, n: number, altro: { scelta?: boolean; tocca?: () => void } = {}) =>
    p && <Figurina key={p.id} numero={p.gadget_id!} nome={modello(p)?.nome ?? ''} immagine={immagini[chiave(p)] ?? immagini[p.gadget_id!]} quanti={n} foil={!!p.oro} {...altro} />

  const uscita = vista === 'uscita' ? aperte.find((p) => p.id === aperta) : undefined
  if (uscita) {
    const oro = !!uscita.oro
    const immagine = immagini[chiave(uscita)]
    const doppione = aperte.some((p) => p.id !== uscita.id && p.gadget_id === uscita.gadget_id && !p.oro)
    return (
      <section className={`ps1 ps1-telefono ga-uscita ${oro ? 'ga-oro' : ''}`} key={uscita.id} role="status">
        <p>È uscito<small>{uscita.motivo}</small></p>
        <div className="ga-quadro"><i />{immagine && <img src={immagine} alt="" />}</div>
        <Cromo come="h2">{modello(uscita)?.nome}</Cromo>
        {oro ? <Cromo k="r" className="ga-foil">FOIL! Unico al mondo!</Cromo> : <p>{doppione ? 'Doppione: buono da scambiare' : 'Questo ti mancava!'}</p>}
        <div className="ga-due">
          {chiuse.length > 0 && <button className="rosso" disabled={invio} onClick={apri}>Apri il prossimo</button>}
          <button className="blu" onClick={() => setVista('album')}>Album</button>
          <button className="verde" onClick={() => setVista('scambia')}>Scambia</button>
        </div>
      </section>
    )
  }

  const proposta = m.ricevute.find((s) => !rimandati.includes(s.id))
  if (proposta) {
    const [sua, tua] = [proposta.da_pallina, proposta.a_pallina].map((id) => g.palline.find((p) => p.id === id))
    const avatar = facce?.[proposta.da]?.avatar
    return (
      <section className="ga-libro">
        <header><h2>Scambio?</h2><button type="button" onClick={() => setRimandati((v) => [...v, proposta.id])}>Dopo</button></header>
        <div className="ga-pagina">
          <div className="ga-chi">{avatar && <img src={avatar} alt="" />}<p><b>{nome(proposta.da)}</b>vuole uno dei tuoi</p></div>
          <div className="ga-per">
            <div><p>{nome(proposta.da)} ti dà</p>{figurina(sua, 1)}<p className="ga-nota">{g.pezzo(proposta.da_pallina)}{sua && !quanti(sua) && <b> Ti manca!</b>}</p></div>
            <div><p>In cambio di</p>{figurina(tua, 1)}<p className="ga-nota">{g.pezzo(proposta.a_pallina)}{tua && quanti(tua) > 1 && ` Ne hai ${quanti(tua)}`}</p></div>
          </div>
          {errore && <p className="ga-errore" role="alert">{errore}</p>}
          <button className="ga-tasto rosso" disabled={invio} onClick={() => scambio('accetta', { scambio: proposta.id })}>Scambio!</button>
          <button className="ga-tasto" disabled={invio} onClick={() => scambio('rifiuta', { scambio: proposta.id })}>Mavvattanaffanculo<small>per cortesia</small></button>
        </div>
      </section>
    )
  }

  const caselle = album(g, io)
  const trovati = caselle.filter((c) => c.normali + c.oro > 0).length
  const altrui = g.palline.filter((p) => p.profilo_id !== io && p.aperta_il)
  if (vista === 'regala') {
    const mazzo = aperte.filter((p, i) => aperte.findIndex((x) => chiave(x) === chiave(p)) === i).sort((a, b) => quanti(b) - quanti(a) || a.gadget_id! - b.gadget_id!)
    const dono = aperte.find((p) => p.id === mia)
    return (
      <section className="ga-libro">
        <header><h2>Regala</h2><button type="button" onClick={() => { setSicuro(false); setVista('album') }}>Album</button></header>
        <div className="ga-pagina">
          {errore && <p className="ga-errore" role="alert">{errore}</p>}
          {!mazzo.length ? <p>Non hai ancora niente da regalare.</p> : (
            <>
              <h3 id="ga-dono">Cosa regali?</h3>
              <div className="ga-fila" role="group" aria-labelledby="ga-dono">{mazzo.map((p) => figurina(p, quanti(p), { scelta: dono && chiave(p) === chiave(dono), tocca: () => { setMia(p.id); setSicuro(false) } }))}</div>
              <h3 id="ga-achi">A chi?</h3>
              <div className="ga-persone" role="group" aria-labelledby="ga-achi">{persone.filter((p) => p.id !== io).map((p) => <button type="button" key={p.id} aria-pressed={p.id === aChi} onClick={() => { setAChi(p.id); setSicuro(false) }}>{p.nome}</button>)}</div>
              <p className="ga-patto">{dono && aChi ? sicuro ? `${g.pezzo(dono.id)} diventa di ${nome(aChi)} e tu non ricevi niente. Sicuro?` : `${g.pezzo(dono.id)} a ${nome(aChi)}` : dono ? 'Tocca a chi lo regali' : 'Tocca la figurina che regali'}</p>
              {sicuro && dono && aChi ? (
                <div className="ga-sicuro">
                  <button className="ga-tasto rosso" disabled={invio} onClick={async () => {
                    setSicuro(false)
                    if (await scambio('regala', { mia: dono.id, a: aChi })) { setMia(null); setAChi(null); setVista('album') }
                  }}>Sì, regalo</button>
                  <button className="ga-tasto" onClick={() => setSicuro(false)}>No</button>
                </div>
              ) : <button className="ga-tasto rosso" disabled={invio || !dono || !aChi} onClick={() => setSicuro(true)}>Regala</button>}
            </>
          )}
        </div>
      </section>
    )
  }
  if (vista === 'scambia') {
    const uniche = (v: Pallina[]) => v.filter((p, i) => v.findIndex((x) => chiave(x) === chiave(p)) === i)
    // Prima quello che manca e i doppioni: sono gli scambi che si fanno volentieri.
    const vetrina = uniche(altrui).sort((a, b) => Number(quanti(a) > 0) - Number(quanti(b) > 0) || a.gadget_id! - b.gadget_id!)
    const mazzo = uniche(aperte).sort((a, b) => quanti(b) - quanti(a) || a.gadget_id! - b.gadget_id!)
    const chi = [...new Set(altrui.filter((p) => chiave(p) === voglio).map((p) => p.profilo_id))]
    const lui = da && chi.includes(da) ? da : chi.length === 1 ? chi[0] : null
    const sua = altrui.find((p) => chiave(p) === voglio && p.profilo_id === lui)
    const do_ = aperte.find((p) => p.id === mia)
    return (
      <section className="ga-libro">
        <header><h2>Scambia</h2><button type="button" onClick={() => setVista('album')}>Album</button></header>
        <div className="ga-pagina">
          {errore && <p className="ga-errore" role="alert">{errore}</p>}
          {m.mandate.map((s) => (
            <p key={s.id} className="ga-attesa"><span>In attesa di {nome(s.a)}: {g.pezzo(s.da_pallina)} per {g.pezzo(s.a_pallina)}</span>
              <button type="button" disabled={invio} onClick={() => scambio('ritira', { scambio: s.id })}>Ritira</button></p>
          ))}
          {!vetrina.length || !mazzo.length ? <p>{mazzo.length ? 'Per ora nessun altro ha gacha aperti.' : 'Non hai ancora niente da dare.'}</p> : (
            <>
              <h3 id="ga-vuoi">Cosa vuoi?</h3>
              <div className="ga-fila" role="group" aria-labelledby="ga-vuoi">{vetrina.map((p) => figurina(p, 1, { scelta: chiave(p) === voglio, tocca: () => { setVoglio(chiave(p)); setDa(null) } }))}</div>
              {chi.length > 1 && <div className="ga-persone" role="group" aria-label="Da chi">{chi.map((x) => <button type="button" key={x} aria-pressed={x === lui} onClick={() => setDa(x)}>{nome(x)}</button>)}</div>}
              <h3 id="ga-dai">Cosa dai in cambio?</h3>
              <div className="ga-fila" role="group" aria-labelledby="ga-dai">{mazzo.map((p) => figurina(p, quanti(p), { scelta: do_ && chiave(p) === chiave(do_), tocca: () => setMia(p.id) }))}</div>
              <p className="ga-patto">{sua && do_ ? `${g.pezzo(do_.id)} per ${g.pezzo(sua.id)} di ${nome(lui!)}` : !voglio ? 'Tocca la figurina che vuoi' : !lui ? 'Tocca da chi la vuoi' : 'Tocca la figurina che dai'}</p>
              <button className="ga-tasto rosso" disabled={invio || !sua || !do_} onClick={async () => {
                if (await scambio('proponi', { mia: do_!.id, sua: sua!.id })) { setVoglio(null); setDa(null); setMia(null) }
              }}>{lui ? `Proponi a ${nome(lui)}` : 'Proponi'}</button>
            </>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="ga-libro">
      <header><h2>Album gacha</h2><b>{trovati} su {caselle.length}</b></header>
      <div className="ga-pagina">
        {errore && <p className="ga-errore" role="alert">{errore}</p>}
        {chiuse.length > 0 && (
          <div className="ga-chiuse">
            <p>{chiuse.length === 1 ? 'Hai un gacha da aprire' : `Hai ${chiuse.length} gacha da aprire`}<small>{chiuse[0].motivo}</small></p>
            <button type="button" className="ga-tasto rosso" disabled={invio} onClick={apri}>Apri il gacha</button>
          </div>
        )}
        {inCoda > 0 && <p className="ga-nota">{inCoda === 1 ? 'Hai vinto un gacha' : `Hai vinto ${inCoda} gacha`}: si apre quando la regia dà il via.</p>}
        <div className="ga-album">
          {caselle.map((c) => {
            const n = c.normali + c.oro
            const altri = altrui.find((p) => p.gadget_id === c.gadget.id)
            return <Figurina key={c.gadget.id} numero={c.gadget.id} nome={c.gadget.nome} immagine={immagini[chiaveImmagine(c.gadget.id, c.oro > 0)] ?? immagini[c.gadget.id]} quanti={n} foil={c.oro > 0} antinatale={c.antinatale}
              tocca={() => {
                const mio = aperte.find((p) => p.gadget_id === c.gadget.id)
                if (mio) setMia(mio.id)
                else if (altri) setVoglio(chiave(altri))
                setVista('scambia')
              }} />
          })}
        </div>
        {aperte.length > 0 && <button type="button" className="ga-tasto" onClick={() => setVista('regala')}>Regala un gacha</button>}
        <p className="ga-nota">{aperte.length ? 'Tocca una casella per scambiare' : 'I gacha si vincono coi giochi. Quello che esce è tutta fortuna.'}</p>
        {m.mie.length > 0 && (
          <details className="ga-origini">
            <summary>Da dove arrivano</summary>
            <ul>{[...m.mie].sort((a, b) => Date.parse(b.vinta_il) - Date.parse(a.vinta_il)).map((p) => {
              const da = g.avutoDa(p)
              return <li key={p.id}><b>{g.pezzo(p.id)}</b><span>{p.motivo}{p.gioco !== 'antinatale' && `, alle ${oraItaliana(Date.parse(p.vinta_il))}`}</span>{da && <span>Avuto da {nome(da.chi)}, {da.come}</span>}</li>
            })}</ul>
          </details>
        )}
      </div>
    </section>
  )
}
