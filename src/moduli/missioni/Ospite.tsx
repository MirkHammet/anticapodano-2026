import { useState, type ReactNode } from 'react'
import { usePersone, type Persona } from '../../comune/persone'
import { Cifre, Contatto, Radio } from '../../comune/radio/Radio'
import { lire } from '../squizz/motore'
import { comeAndata, useAzione, useMieMissioni, type MieMissioni, type Missione } from './motore'
import './missioni.css'

type Passo = 'fatta' | 'accusa' | 'cambia' | 'svelate' | null
type Manda = (azione: string, valori?: Record<string, unknown>) => void

export default function Ospite() {
  const g = useMieMissioni()
  const { persone, nome } = usePersone()
  const { fai, errore, invio } = useAzione(g?.ricarica ?? (() => undefined))
  const [passo, setPasso] = useState<Passo>(null)
  const [viste, segnaVista] = useViste()
  if (!g) return <Radio><Contatto detto="Attendere, prego..." frequenza="500.00" /></Radio>
  const manda = async (azione: string, valori?: Record<string, unknown>) => { if (await fai(azione, valori)) setPasso(null) }
  const altri = persone.filter((p) => p.id !== g.io)
  const indietro = () => setPasso(null)
  const accusa = g.accuseAMe[0]
  const daConfermare = g.daConfermare[0]
  const daVotare = g.daVotare[0]
  const novita = novitaDi(g, nome).find((n) => !viste.includes(n.chiave))
  const comune = { g, nome, invio, manda, indietro }

  // Prima chi aspetta una risposta, poi com'è finita, poi la missione.
  const schermo = accusa ? (
    <>
      <Allarme grande>Ti hanno visto</Allarme>
      <Contatto chi={accusa.da} nome={nome(accusa.da)} detto="Dice di te:" frequenza="500.05" />
      <div className="radio-riquadro mi-corpo"><p className="mi-forte">«{accusa.frase}»</p>
        <p className="mi-nota">Se ha capito lo scopo, devi ammetterlo. La frase resta scritta e si vedrà quando la missione viene svelata.</p></div>
      <button className="si grande" disabled={invio} onClick={() => manda('rispondi', { accusa: accusa.id, vero: true })}>Beccato</button>
      <button className="no" disabled={invio} onClick={() => manda('rispondi', { accusa: accusa.id, vero: false })}>Ti sbagli</button>
    </>
  ) : daConfermare ? (
    <>
      <Allarme>Chiamata in arrivo</Allarme>
      <Contatto chi={daConfermare.profilo_id} nome={nome(daConfermare.profilo_id)} detto="Dice di avercela fatta." frequenza="500.02" />
      <Testo m={daConfermare} prima="Doveva:"><p className="mi-nota">È successo davvero?</p></Testo>
      <button className="si grande" disabled={invio} onClick={() => manda('conferma', { missione: daConfermare.id, vero: true })}>Sì, confermo</button>
      <button className="no" disabled={invio} onClick={() => manda('conferma', { missione: daConfermare.id, vero: false })}>No</button>
    </>
  ) : daVotare ? <Voto c={daVotare} {...comune} />
    : novita ? (
      <>
        <Contatto chi={novita.chi} nome={novita.chi && nome(novita.chi)} detto={novita.detto} frequenza="500.01" />
        <div className={`radio-riquadro mi-esito ${novita.bene ? '' : 'male'}`}>
          <h2>{novita.titolo}</h2>
          {novita.punti !== 0 && <p className="mi-timbro">{segno(novita.punti)}</p>}
          <p>{novita.sotto}</p>
        </div>
        <button className="si grande" onClick={() => segnaVista(novita.chiave)}>Capito</button>
      </>
    ) : passo === 'fatta' ? <Testimone altri={altri} {...comune} />
      : passo === 'accusa' && g.sgamateRimaste > 0 && !g.ferme ? <Accusa altri={altri} {...comune} />
        : passo === 'cambia' && g.mia ? <Cambia mia={g.mia} {...comune} />
          : passo === 'svelate' ? <Svelate {...comune} />
            : <Partenza vai={setPasso} {...comune} />
  return <Radio className="missioni">{schermo}{errore && <p className="mi-errore" role="alert">{errore}</p>}</Radio>
}

type Comune = { g: MieMissioni; nome: (id: string | null | undefined) => string; invio: boolean; manda: Manda; indietro: () => void }

/** La schermata di partenza: la missione in corso, o cosa si può fare senza. */
function Partenza({ g, nome, invio, manda, vai }: Comune & { vai: (p: Passo) => void }) {
  const [coperta, setCoperta] = useState(false)
  const { mia, stato } = g
  const inAttesa = g.accuse.filter((a) => a.da === g.io && a.stato === 'in_attesa')
  const numero = g.missioni.filter((m) => m.profilo_id === g.io && m.stato !== 'cambiata').length
  const nota = inAttesa.length > 0 && <p className="mi-nota">Hai provato a sgamare {inAttesa.map((a) => nome(a.a)).join(' e ')}: aspetto la risposta.</p>
  const altre = (
    <div className="mi-tasti">
      {!g.ferme && g.sgamateRimaste > 0 && <button onClick={() => vai('accusa')}>Sgama</button>}
      {!g.ferme && mia?.stato === 'in_corso' && <button onClick={() => vai('cambia')}>Cambia missione</button>}
      {mia && <button aria-pressed={coperta} onClick={() => setCoperta(!coperta)}>{coperta ? 'Fammela leggere' : 'Nascondi'}</button>}
      {g.svelate.length > 0 && <button onClick={() => vai('svelate')}>Svelate: {g.svelate.length}</button>}
    </div>
  )
  if (!mia) {
    const finite = g.missioni.filter((m) => m.profilo_id === g.io && ['riuscita', 'bruciata', 'fallita'].includes(m.stato))
    return (
      <>
        <Contatto detto={!stato.attive ? 'Restate in ascolto.' : g.ferme ? 'Missioni ferme.' : 'Ne vuoi ancora?'} frequenza="500.01" />
        <div className="radio-riquadro mi-esito">
          <h2>{finite.length ? 'Hai finito le tue missioni' : 'Nessuna missione'}</h2>
          {finite.length > 0 && <div className="mi-finite">{finite.slice(-4).map((m) => <Timbro key={m.id} m={m} punti={stato.punti_riuscita} />)}</div>}
          <p>{!stato.attive ? (finite.length ? 'Si sono chiusi i giochi.' : 'Le missioni arrivano a serata iniziata.')
            : g.costoExtra !== null ? 'Chi ne vuole ancora se la compra. Ogni volta costa il doppio.' : 'Intanto puoi rovinare quelle degli altri.'}</p>
          {nota}
        </div>
        {!g.ferme && g.costoExtra !== null && (
          <>
            <Tasca lire={g.mieLire} />
            <button className="si grande" disabled={invio || g.costoExtra > g.mieLire} onClick={() => manda('compra')}>{g.costoExtra > g.mieLire ? `Costa ${lire(g.costoExtra)}` : `Compra: ${lire(g.costoExtra)}`}</button>
          </>
        )}
        {altre}
      </>
    )
  }
  return (
    <>
      <Contatto detto={g.ferme ? 'Missioni ferme.' : mia.stato === 'da_confermare' ? 'Aspetto la conferma.' : 'Ascolta bene.'} frequenza="500.01" />
      <div className="mi-titolo"><b>Missione {numero}</b><span>vale {stato.punti_riuscita} punti</span></div>
      {coperta ? <div className="radio-riquadro mi-corpo mi-coperta"><b>Coperta</b><p className="mi-nota">Così chi ti sta accanto non legge.</p></div>
        : <Testo m={mia}>{nota || <p className="mi-nota">Se ti sgamano è bruciata.</p>}</Testo>}
      {mia.stato === 'da_confermare' ? (
        <div className="radio-riquadro mi-attesa"><p>Decide <b>{nome(mia.testimone_id)}</b>, sul suo telefono.</p><button disabled={invio} onClick={() => manda('ripensaci')}>Ho sbagliato</button></div>
      ) : !g.ferme && <button className="si grande" onClick={() => vai('fatta')}>Fatta!</button>}
      {altre}
    </>
  )
}

function Testimone({ altri, invio, manda, indietro }: Comune & { altri: Persona[] }) {
  return (
    <>
      <Contatto detto="Chi può confermare?" frequenza="500.01" />
      <div><p className="mi-forte">Chi ci è cascato, o chi ti ha visto?</p><p className="mi-nota">Legge la missione sul suo telefono e risponde al volo.</p></div>
      <div className="mi-nomi">{altri.map((p) => <button key={p.id} disabled={invio} onClick={() => manda('fatta', { chi: p.id })}>{p.nome}</button>)}</div>
      <button className="mi-fondo" onClick={indietro}>Torna indietro</button>
    </>
  )
}

function Cambia({ g, mia, invio, manda, indietro }: Comune & { mia: Missione }) {
  const costa = g.costoCambio
  const basta = costa <= g.mieLire
  return (
    <>
      <Contatto detto={costa ? 'Niente è gratis, soldato.' : 'Te la cambio, per stavolta.'} frequenza="500.01" />
      <Testo m={mia} />
      {costa > 0 && <Tasca lire={g.mieLire} />}
      <p className="mi-forte mi-centro">{costa ? (basta ? `Ti costa ${lire(costa)}.` : `Il prossimo cambio costa ${lire(costa)}: non ti bastano.`) : 'Il primo cambio è gratis, i prossimi si pagano.'}</p>
      {basta && <button className="no grande" disabled={invio} onClick={() => manda('cambia', { missione: mia.id })}>{costa ? `Paga ${lire(costa)}` : 'Cambiala'}</button>}
      <button className="si" onClick={indietro}>Mi tengo questa</button>
    </>
  )
}

function Accusa({ g, altri, invio, manda, indietro }: Comune & { altri: Persona[] }) {
  const [chi, setChi] = useState('')
  const [frase, setFrase] = useState('')
  const uno = g.sgamateRimaste === 1
  return (
    <form className="mi-accusa" onSubmit={(e) => { e.preventDefault(); if (chi && frase.trim()) manda('accusa', { chi, frase: frase.trim() }) }}>
      <div className="mi-titolo"><b className="mi-forte">Sei in missione!</b><span>500.05</span></div>
      <div className="mi-nomi" role="group" aria-label="Chi vuoi sgamare">{altri.map((p) => <button type="button" key={p.id} aria-pressed={chi === p.id} onClick={() => setChi(p.id)}>{p.nome}</button>)}</div>
      <textarea rows={2} value={frase} onChange={(e) => setFrase(e.target.value.replace(/\n/g, ' '))} maxLength={200} placeholder="Cosa sta cercando di ottenere?" aria-label="Cosa sta cercando di ottenere" />
      <div className="mi-penali">
        <div><b>+{g.stato.punti_sgamata}</b>se è giusta</div>
        <div className="male"><b>-{g.penale}</b>se sbagli</div>
        <div><b>{g.sgamateRimaste}</b>{uno ? 'è l\'ultima' : 'in tutta la sera'}</div>
      </div>
      <button className="no grande mi-fondo" disabled={invio || !chi || !frase.trim()}>Sgama{chi && ` ${altri.find((p) => p.id === chi)?.nome}`}</button>
      <button type="button" onClick={indietro}>Lascia perdere</button>
    </form>
  )
}

function Voto({ g, c, nome, invio, manda }: Comune & { c: MieMissioni['daVotare'][number] }) {
  const m = g.missioni.find((x) => x.id === c.missione_id)!
  const s = c.voto_scade_il ? Math.max(0, Math.ceil((Date.parse(c.voto_scade_il) - g.ora) / 1000)) : null
  return (
    <>
      <div className="mi-titolo"><div><h2 className="mi-forte">Contestazione</h2><p className="mi-nota">Decidono gli altri</p></div>
        {s !== null && <Cifre testo={`${String(Math.floor(s / 60)).padStart(2, '0')}.${String(s % 60).padStart(2, '0')}`} alto={44} nome="Tempo per votare" />}</div>
      <Testo m={m} prima={`La missione di ${nome(m.profilo_id)}:`} />
      <div className="radio-riquadro"><p className="mi-nota">{nome(c.da)} contesta:</p><p className="mi-forte">«{c.frase}»</p>
        <p className="mi-nota">Voti arrivati: {Object.keys(c.voti).length}. In parità vale.</p></div>
      <div className="mi-due"><button className="si grande" disabled={invio} onClick={() => manda('vota', { contestazione: c.id, vale: true })}>Vale</button>
        <button className="no grande" disabled={invio} onClick={() => manda('vota', { contestazione: c.id, vale: false })}>Non vale</button></div>
    </>
  )
}

function Svelate({ g, nome, manda, indietro }: Comune) {
  return (
    <>
      <div className="mi-titolo"><h2 className="mi-forte">Missioni svelate</h2><span>{g.svelate.length}</span></div>
      <div className="mi-elenco">
        {g.svelate.map((m) => <Svelata key={m.id} m={m} nome={nome} accuse={g.accuse.filter((a) => a.missione_id === m.id)} puo={g.puoContestare(m)} manda={(frase) => manda('contesta', { missione: m.id, frase })} />)}
      </div>
      <button onClick={indietro}>Torna indietro</button>
    </>
  )
}

function Svelata({ m, nome, accuse, puo, manda }: { m: Missione; nome: (id: string) => string; accuse: { id: number; da: string; frase: string; stato: string }[]; puo: boolean; manda: (frase: string) => void }) {
  const [frase, setFrase] = useState<string | null>(null)
  return (
    <details className="mi-svelata radio-riquadro">
      <summary><b>{nome(m.profilo_id)}</b><span className={m.stato === 'riuscita' && m.valida ? 'bene' : 'male'}>{comeAndata(m)}</span></summary>
      <p><b>{m.titolo}.</b> {m.testo}</p>
      {accuse.map((a) => <p key={a.id} className="mi-nota">{nome(a.da)} aveva detto: «{a.frase}» ({a.stato === 'giusta' ? 'giusto' : 'negato'})</p>)}
      {puo && (frase === null ? <button onClick={() => setFrase('')}>Contesta</button> : (
        <form onSubmit={(e) => { e.preventDefault(); if (frase.trim()) manda(frase.trim()) }}>
          <input value={frase} onChange={(e) => setFrase(e.target.value)} maxLength={200} placeholder="Perché?" aria-label="Perché la contesti" /><button className="no">Manda</button>
        </form>
      ))}
    </details>
  )
}

const Allarme = ({ grande, children }: { grande?: boolean; children: ReactNode }) => <div className={`mi-allarme ${grande ? 'grande' : ''}`} role="alert"><i aria-hidden>!</i><h2>{children}</h2></div>

const Testo = ({ m, prima, children }: { m: Missione; prima?: string; children?: ReactNode }) => (
  <div className={`mi-testo mi-corpo radio-riquadro ${m.testo.length > 110 ? 'mi-lungo' : ''}`}>
    <div><p className="mi-nota">{prima ?? m.titolo}</p><p className="mi-forte">{m.testo}</p><p className="mi-nota">Riuscita quando: {m.riuscita}</p></div>
    {children}
  </div>
)

const Tasca = (p: { lire: number }) => <div className="mi-titolo radio-riquadro"><span>In tasca hai</span><b className="oro">{lire(p.lire)}</b></div>

const Timbro = ({ m, punti }: { m: Missione; punti: number }) => {
  const bene = m.stato === 'riuscita' && m.valida
  return <div className={bene ? 'bene' : 'male'}><b>{bene ? `+${punti}` : comeAndata(m)}</b></div>
}

const segno = (n: number) => (n > 0 ? `+${n}` : String(n))

type Novita = { chiave: string; chi?: string; titolo: string; detto: string; punti: number; sotto: string; bene: boolean }

/** Com'è andata a finire: le mie missioni chiuse e le mie accuse, una volta sola. */
function novitaDi(g: MieMissioni, nome: (id: string | null | undefined) => string): Novita[] {
  const missioni = g.missioni.filter((m) => m.profilo_id === g.io && (m.stato === 'riuscita' || m.stato === 'bruciata')).map((m): Novita => {
    const a = g.accuse.find((x) => x.missione_id === m.id && x.stato === 'giusta')
    return m.stato === 'riuscita'
      ? { chiave: `m${m.id}`, titolo: 'Missione compiuta', detto: 'Ottimo lavoro.', punti: g.stato.punti_riuscita, sotto: `${m.testimone_id ? `${nome(m.testimone_id)} ha confermato. ` : ''}Ora la vedono tutti.`, bene: true }
      : { chiave: `m${m.id}b`, titolo: 'Missione bruciata', detto: 'Che figura di merda.', punti: 0, sotto: a ? `Ti ha sgamato ${nome(a.da)}.` : 'Ti hanno sgamato.', bene: false }
  })
  const rimaste = g.sgamateRimaste === 0 ? 'Non te ne restano altre.' : g.sgamateRimaste === 1 ? 'Te ne resta una per tutta la sera.' : `Te ne restano ${g.sgamateRimaste}.`
  const mie = g.accuse.filter((a) => a.da === g.io && a.stato !== 'in_attesa')
  let errori = 0
  const accuse = mie.map((a): Novita => a.stato === 'giusta'
    ? { chiave: `a${a.id}`, chi: a.a, titolo: 'Sgamata riuscita', detto: 'Mi hai beccato.', punti: g.stato.punti_sgamata, sotto: `La sua missione è bruciata. ${rimaste}`, bene: true }
    : { chiave: `a${a.id}n`, chi: a.a, titolo: 'Sgamata a vuoto', detto: 'Ti sbagli.', punti: -g.stato.penali[Math.min(errori++, g.stato.penali.length - 1)], sotto: rimaste, bene: false })
  return [...missioni, ...accuse]
}

const CASSETTO = 'missioni-viste'
function useViste(): [string[], (chiave: string) => void] {
  const [viste, setViste] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(CASSETTO) ?? '[]') } catch { return [] } })
  return [viste, (chiave) => setViste((v) => {
    const nuove = [...v, chiave]
    try { localStorage.setItem(CASSETTO, JSON.stringify(nuove)) } catch { /* memoria piena o negata: la rivedrà */ }
    return nuove
  })]
}
