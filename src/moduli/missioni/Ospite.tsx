import { useState } from 'react'
import { usePersone, type Persona } from '../../comune/persone'
import { lire, migliaia } from '../squizz/motore'
import { comeAndata, useAzione, useMieMissioni, type Missione } from './motore'
import './missioni.css'

export default function Ospite() {
  const g = useMieMissioni()
  const { persone, nome } = usePersone()
  const { fai, errore, invio } = useAzione(g?.ricarica ?? (() => undefined))
  const [passo, setPasso] = useState<'fatta' | 'accusa' | 'cambia' | null>(null)
  if (!g) return <p className="ciano">Attendere, prego...</p>
  const altri = persone.filter((p) => p.id !== g.io)
  const { mia, stato } = g
  const manda = async (azione: string, valori?: Record<string, unknown>) => { if (await fai(azione, valori)) setPasso(null) }

  return (
    <section className="missioni">
      <h2 className="fascia"><span>MISSIONE SEGRETA</span></h2>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {g.daConfermare.map((m) => (
        <div key={m.id} className="mi-urgente">
          <p>{nome(m.profilo_id)} dice di avercela fatta, e che tu puoi confermarlo:</p>
          <Testo m={m} />
          <p>È vero?</p>
          <div className="riga"><button className="tasto-verde" disabled={invio} onClick={() => manda('conferma', { missione: m.id, vero: true })}>Sì, confermo</button>
            <button className="tasto-rosso" disabled={invio} onClick={() => manda('conferma', { missione: m.id, vero: false })}>No</button></div>
        </div>
      ))}
      {g.accuseAMe.map((a) => (
        <div key={a.id} className="mi-urgente">
          <p>{nome(a.da)} prova a sgamarti: «{a.frase}»</p>
          <p className="nota">Se ha capito lo scopo, devi ammetterlo. La frase resta scritta e si vedrà quando la missione viene svelata.</p>
          <div className="riga"><button className="tasto-rosso" disabled={invio} onClick={() => manda('rispondi', { accusa: a.id, vero: true })}>Beccato</button>
            <button disabled={invio} onClick={() => manda('rispondi', { accusa: a.id, vero: false })}>Ti sbagli</button></div>
        </div>
      ))}
      {g.daVotare.map((c) => {
        const m = g.missioni.find((x) => x.id === c.missione_id)!
        return (
          <div key={c.id} className="mi-urgente">
            <p>{nome(c.da)} contesta la missione di {nome(m.profilo_id)}: «{c.frase}»</p>
            <Testo m={m} />
            <div className="riga"><button disabled={invio} onClick={() => manda('vota', { contestazione: c.id, vale: true })}>La missione vale</button>
              <button disabled={invio} onClick={() => manda('vota', { contestazione: c.id, vale: false })}>Non vale</button></div>
          </div>
        )
      })}

      {!stato.attive && !g.svelate.length && <p>Le missioni arrivano a serata iniziata.</p>}
      {mia && <Testo m={mia} />}
      {stato.attive && !mia && <p>Hai finito le tue missioni. Adesso puoi rovinare quelle degli altri{g.costoExtra !== null && ', o comprarne un\'altra'}.</p>}
      {mia?.stato === 'da_confermare' && (
        <p>Aspetto la conferma di <span className="giallo">{nome(mia.testimone_id)}</span>. <button className="discreto" onClick={() => manda('ripensaci')}>Ho sbagliato</button></p>
      )}
      {stato.attive && g.ferme && <p className="ciano">Missioni ferme.</p>}
      {!g.ferme && (
        <>
          <div className="scelte">
            {mia?.stato === 'in_corso' && <button className="tasto-verde" aria-expanded={passo === 'fatta'} onClick={() => setPasso(passo === 'fatta' ? null : 'fatta')}>Fatta!</button>}
            {g.sgamateRimaste > 0 && <button className="tasto-giallo" aria-expanded={passo === 'accusa'} onClick={() => setPasso(passo === 'accusa' ? null : 'accusa')}>Sgama</button>}
            {mia?.stato === 'in_corso' && <button aria-expanded={passo === 'cambia'} onClick={() => setPasso(passo === 'cambia' ? null : 'cambia')}>Cambia missione</button>}
            {g.costoExtra !== null && <button disabled={invio || g.costoExtra > g.mieLire} onClick={() => manda('compra')}>Compra una missione: {lire(g.costoExtra)}</button>}
          </div>
          {g.costoExtra !== null && g.costoExtra > g.mieLire && <p className="nota">Hai {lire(g.mieLire)}: non bastano.</p>}
          {passo === 'fatta' && <Chi domanda="Chi può confermarlo? Legge la missione sul suo telefono." persone={altri} scegli={(id) => manda('fatta', { chi: id })} />}
          {passo === 'cambia' && mia && (g.costoCambio > g.mieLire
            ? <p>Il prossimo cambio costa {lire(g.costoCambio)} e tu ne hai {migliaia(g.mieLire)}.</p>
            : <div className="riga"><span>{g.costoCambio ? `Ti costa ${lire(g.costoCambio)}.` : 'Il primo cambio è gratis, i prossimi si pagano.'} Sicuro?</span>
              <button className="tasto-rosso" disabled={invio} onClick={() => manda('cambia', { missione: mia.id })}>Sì</button></div>)}
          {passo === 'accusa' && <Accusa persone={altri} penale={g.penale} rimaste={g.sgamateRimaste} invio={invio} manda={(chi, frase) => manda('accusa', { chi, frase })} />}
        </>
      )}
      {g.accuse.filter((a) => a.da === g.io && a.stato === 'in_attesa').map((a) => <p key={a.id} className="ciano">Hai provato a sgamare {nome(a.a)}: aspetto la risposta.</p>)}

      {g.svelate.length > 0 && <h2 className="fascia"><span>SVELATE</span></h2>}
      {g.svelate.map((m) => <Svelata key={m.id} m={m} nome={nome} accuse={g.accuse.filter((a) => a.missione_id === m.id)} puo={g.puoContestare(m)} manda={(frase) => manda('contesta', { missione: m.id, frase })} />)}
    </section>
  )
}

const Testo = ({ m }: { m: Missione }) => (
  <div className="mi-testo"><p className="giallo">{m.titolo}</p><p>{m.testo}</p><p className="nota">Riuscita quando: {m.riuscita}</p></div>
)

function Chi({ domanda, persone, scegli }: { domanda: string; persone: Persona[]; scegli: (id: string) => void }) {
  return <div className="scelte"><p>{domanda}</p>{persone.map((p) => <button key={p.id} onClick={() => scegli(p.id)}>{p.nome}</button>)}</div>
}

function Accusa({ persone, penale, rimaste, invio, manda }: { persone: Persona[]; penale: number; rimaste: number; invio: boolean; manda: (chi: string, frase: string) => void }) {
  const [chi, setChi] = useState('')
  const [frase, setFrase] = useState('')
  return (
    <form className="mi-accusa" onSubmit={(e) => { e.preventDefault(); if (chi && frase.trim()) manda(chi, frase.trim()) }}>
      <select value={chi} onChange={(e) => setChi(e.target.value)} aria-label="Chi vuoi sgamare"><option value="">Chi?</option>{persone.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      <input value={frase} onChange={(e) => setFrase(e.target.value)} maxLength={200} placeholder="Cosa sta cercando di ottenere?" aria-label="Cosa sta cercando di ottenere" />
      <button className="tasto-giallo" disabled={invio || !chi || !frase.trim()}>Sgama</button>
      <p className="nota">{rimaste === 1 ? 'È il tuo ultimo tentativo della serata.' : `Hai ${rimaste} tentativi in tutta la sera, giusti o sbagliati.`} Se sbagli perdi {penale === 1 ? '1 punto' : `${penale} punti`}.</p>
    </form>
  )
}

function Svelata({ m, nome, accuse, puo, manda }: { m: Missione; nome: (id: string) => string; accuse: { id: number; da: string; frase: string; stato: string }[]; puo: boolean; manda: (frase: string) => void }) {
  const [frase, setFrase] = useState<string | null>(null)
  return (
    <details className="mi-svelata">
      <summary>{nome(m.profilo_id)}: {m.titolo}, <span className={m.stato === 'riuscita' && m.valida ? 'verde' : 'rosso'}>{comeAndata(m)}</span></summary>
      <Testo m={m} />
      {accuse.map((a) => <p key={a.id}>{nome(a.da)} aveva detto: «{a.frase}» ({a.stato === 'giusta' ? 'giusto' : 'negato'})</p>)}
      {puo && (frase === null ? <button onClick={() => setFrase('')}>Contesta</button> : (
        <form className="riga" onSubmit={(e) => { e.preventDefault(); if (frase.trim()) manda(frase.trim()) }}>
          <input value={frase} onChange={(e) => setFrase(e.target.value)} maxLength={200} placeholder="Perché?" aria-label="Perché la contesti" /><button className="tasto-rosso">Manda</button>
        </form>
      ))}
    </details>
  )
}
