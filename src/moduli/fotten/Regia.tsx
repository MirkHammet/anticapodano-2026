import { useState } from 'react'
import { useDiretta } from '../../comune/diretta'
import { useAdesso } from '../../comune/orologio'
import { supabase } from '../../comune/supabase'
import { Conferma } from '../../regia/Conferma'
import { Attendi, Errore, Gruppo, Luce, Scelta } from '../../regia/Pezzi'
import { comandaFotten, round, useAccesso, useTorneo, type Incontro, type Torneo } from './motore'

type Comanda = (azione: string, valori?: Record<string, unknown>) => Promise<boolean>
type Pagina = 'torneo' | 'calendario' | 'impostazioni' | { incontro: string }

export default function Regia() {
  const t = useTorneo()
  const [pagina, setPagina] = useState<Pagina>('torneo')
  const [errore, setErrore] = useState<string | null>(null)
  if (!t) return <Attendi />
  const comanda: Comanda = async (azione, valori) => {
    const e = await comandaFotten(azione, valori)
    setErrore(e)
    return !e
  }
  const scelto = typeof pagina === 'object' ? t.incontri.find((i) => i.id === pagina.incontro) : undefined
  const torna = <div className="riga largo"><button onClick={() => setPagina('torneo')}>Torna al torneo</button></div>
  return (
    <>
      <Errore testo={errore} />
      {scelto ? <>{torna}<Scheda t={t} i={scelto} comanda={comanda} /></>
        : pagina === 'calendario' ? <>{torna}<Calendario t={t} comanda={comanda} fatto={() => setPagina('torneo')} /></>
          : pagina === 'impostazioni' ? <>{torna}<Impostazioni t={t} comanda={comanda} /></>
            : <Torneo t={t} comanda={comanda} apri={setPagina} />}
    </>
  )
}

function Torneo({ t, comanda, apri }: { t: Torneo; comanda: Comanda; apri: (p: Pagina) => void }) {
  const { attuale, stato, nome, primi } = t
  const inGioco = stato.fase === 'gioco'
  const [gacha] = useDiretta(['palline'], async () => (await supabase.from('palline').select('id').eq('gioco', 'fotten').eq('riferimento', 'torneo')).data, 10_000)
  const pronti = attuale ? [attuale.pronto_a && nome(attuale.a), attuale.pronto_b && nome(attuale.b)].filter(Boolean) : []
  return (
    <>
      <div className="regia-colonna">
        <Gruppo titolo={attuale ? `Incontro ${t.numero(attuale)} di ${t.quanti}` : stato.libera ? 'Partita libera' : 'Adesso'} spiega="Quando hanno risposto in due dal telefono si parte da soli. Finito l'incontro il risultato si segna e si torna al tabellone.">
          {stato.libera ? <>
            <p className="regia-turno"><b>Partita libera</b><span>Gioca chi vuole, senza punti</span></p>
            <button className="w98-principale" onClick={() => comanda('tabellone')}>Torna al torneo</button>
          </> : attuale ? <>
            <p className="regia-turno ft-regia-sfida"><b>{nome(attuale.a)} - {nome(attuale.b)}</b>
              <span>{stato.torna_il ? 'Risultato segnato, tra poco il tabellone' : inGioco ? 'Si combatte' : pronti.length ? `Pronto: ${pronti.join(' e ')}` : 'Devono rispondere dal telefono'}</span></p>
            <div className="regia-due">
              {inGioco ? <button onClick={() => comanda('tabellone')}>Torna al tabellone</button> : <button className="w98-principale" onClick={() => comanda('via')}>Via, si gioca</button>}
              <button disabled={inGioco} onClick={() => comanda('salta', { id: attuale.id })}>Salta per ora</button>
            </div>
            <Risultato i={attuale} t={t} comanda={comanda} />
          </> : primi.length ? <>
            <p className="regia-turno"><b>{primi.map((p) => p.nome).join(', ')}</b><span>{primi.length > 1 ? 'Pari merito: aggiungi uno spareggio dal calendario' : 'Vince il torneo'}</span></p>
            {primi.length === 1 && gacha && (gacha.length ? <p>Il gacha del torneo è già in coda o consegnato.</p>
              : <Conferma testo={`Un gacha a ${primi[0].nome}`} domanda="Lo metto in coda?" fai={() => comanda('gacha', { chi: primi[0].id })} />)}
          </> : <p>Prima scegli chi gioca.</p>}
        </Gruppo>
        <Gioco t={t} comanda={comanda} apri={apri} />
      </div>
      <Gruppo className="riempie" titolo={t.quanti ? `Incontri fatti: ${t.fatti.length} su ${t.quanti}` : 'Incontri'} spiega="Tocca un incontro per correggerlo, rigiocarlo o farlo passare per primo.">
        <ul className="regia-chi scorre">
          {[...t.daFare, ...t.incontri.filter((i) => i.stato === 'saltato'), ...[...t.fatti].reverse()].map((i) => (
            <li key={i.id}><button onClick={() => apri({ incontro: i.id })}>
              <Luce di={i.id === attuale?.id ? 'giallo' : i.stato === 'fatto' ? 'verde' : 'spenta'} />
              <span className="ft-regia-coppia">{nome(i.a)} - {nome(i.b)}</span>
              <small>{i.stato === 'fatto' ? `${i.vincitore ? `vince ${nome(i.vincitore)}` : 'pari'} ${round(i, i.vincitore)}${i.a_mano ? ', a mano' : ''}` : i.stato === 'saltato' ? 'saltato' : i.id === attuale?.id ? 'adesso' : 'da fare'}</small></button></li>
          ))}
          {!t.incontri.length && <li><p className="ft-regia-vuoto">Il calendario non c'è ancora.</p></li>}
        </ul>
        <button className={t.incontri.length ? '' : 'w98-principale'} onClick={() => apri('calendario')}>Chi gioca e calendario</button>
      </Gruppo>
    </>
  )
}

/** Chi ha vinto, scritto a mano. Poi chiede se 2-0 o 2-1, che danno punti diversi; per il pari solo conferma. Compare al posto dei tasti. */
function Risultato({ i, t, comanda }: { i: Incontro; t: Torneo; comanda: Comanda }) {
  const [scelta, setScelta] = useState<string | null | undefined>(undefined)
  const testo = (v: string | null) => (v ? `Vince ${t.nome(v)}` : 'Pari')
  const segna = (stretta: boolean) => { comanda('risultato', { id: i.id, vincitore: scelta, stretta }); setScelta(undefined) }
  if (scelta !== undefined) return (
    <span className="conferma"><span>{testo(scelta)}, {scelta ? 'quanto?' : 'confermi?'}</span>
      {scelta ? <><button className="pericolo" onClick={() => segna(false)}>2-0</button><button className="pericolo" onClick={() => segna(true)}>2-1</button></> : <button className="pericolo" onClick={() => segna(false)}>Sì</button>}
      <button onClick={() => setScelta(undefined)}>No</button></span>
  )
  return <div className="ft-regia-esiti">{[i.a, null, i.b].map((v) => <button key={v ?? 'pari'} aria-pressed={i.stato === 'fatto' && i.vincitore === v} onClick={() => setScelta(v)}>{testo(v)}</button>)}</div>
}

/** Come sta il gioco sul Mac. */
function Gioco({ t, comanda, apri }: { t: Torneo; comanda: Comanda; apri: (p: Pagina) => void }) {
  const accesso = useAccesso()
  const ora = useAdesso(2_000)
  const [tv] = useDiretta([], async () => (await supabase.from('fotten_tv').select('*').eq('id', 1).maybeSingle()).data as { schermo: string | null; occupata: boolean; suono: boolean; visto_il: string | null } | null, 5_000, { fisso: true })
  const { volume, libera } = t.stato
  const vivo = !!tv?.visto_il && ora - Date.parse(tv.visto_il) < 25_000
  const senza = accesso && !accesso.indirizzo
  return (
    <Gruppo titolo="Il gioco sul Mac" spiega="Il volume è quello di Fotten, non della musica. Se il gioco non va, scrivi tu i risultati qui sopra.">
      <p className="ft-regia-luce"><Luce di={senza ? 'spenta' : !vivo ? 'rosso' : tv.suono ? 'verde' : 'giallo'} />
        <span>{senza ? 'Manca l\'indirizzo: i risultati li scrivi tu' : !vivo ? 'Non risponde. Si accende quando Fotten è in onda in TV' : !tv.suono ? 'Audio bloccato: clicca una volta sul Mac' : tv.occupata ? 'Collegato, stanno combattendo' : 'Collegato'}</span></p>
      <div className="riga">
        <span>Volume</span>
        <button aria-label="Abbassa il volume del gioco" disabled={volume <= 0} onClick={() => comanda('imposta', { volume: Math.max(0, volume - 10) })}>-10</button>
        <b className="ft-regia-volume">{volume}</b>
        <button aria-label="Alza il volume del gioco" disabled={volume >= 100} onClick={() => comanda('imposta', { volume: Math.min(100, volume + 10) })}>+10</button>
        <span className="cresce" />
        <button onClick={() => apri('impostazioni')}>Impostazioni</button>
      </div>
      <div className="regia-due">
        {!libera && <Conferma testo="Partita libera" domanda="Senza punti?" fai={() => comanda('libera')} />}
        <Conferma testo="Ricarica il gioco" domanda="Lo riavvio?" fai={() => comanda('ricarica')} />
      </div>
    </Gruppo>
  )
}

function Calendario({ t, comanda, fatto }: { t: Torneo; comanda: Comanda; fatto: () => void }) {
  const dentro = new Set(t.daFare.flatMap((i) => [i.a, i.b]))
  const [fuori, setFuori] = useState<string[]>(() => (dentro.size ? t.persone.filter((p) => !dentro.has(p.id)).map((p) => p.id) : []))
  const [aTesta, setATesta] = useState(t.stato.a_testa)
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const chi = t.persone.filter((p) => !fuori.includes(p.id)).map((p) => p.id)
  const fatti = (id: string) => t.fatti.filter((i) => i.a === id || i.b === id).length
  const mancano = Math.ceil(chi.reduce((s, id) => s + Math.max(0, aTesta - fatti(id)), 0) / 2)
  const fai = async () => { if (await comanda('calendario', { chi, a_testa: aTesta })) fatto() }
  const scelta = (valore: string, metti: (v: string) => void, nome: string, altro: string) => (
    <select value={valore} aria-label={nome} onChange={(e) => metti(e.target.value)}><option value="">Scegli</option>{t.persone.filter((p) => p.id !== altro).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
  )
  return (
    <>
      <Gruppo titolo={`Chi gioca: ${chi.length}`} spiega="Chi arriva tardi o se ne va si aggiunge o si toglie qui, poi si rifà il calendario: i risultati già fatti restano.">
        <div className="regia-persone">
          {t.persone.map((p) => <button key={p.id} aria-pressed={!fuori.includes(p.id)} onClick={() => setFuori(fuori.includes(p.id) ? fuori.filter((x) => x !== p.id) : [...fuori, p.id])}>{p.nome}</button>)}
        </div>
        <Scelta nome="Incontri a testa" valori={[2, 3, 4, 5, 6, 7]} attuale={aTesta} fai={setATesta} />
        <p>Restano circa {mancano} incontri, {Math.round(mancano * 3.5)} minuti in tutto.</p>
        {t.incontri.length
          ? <Conferma className="w98-principale" testo="Rifai il calendario" domanda="Cambio gli incontri ancora da fare?" fai={fai} />
          : <button className="w98-principale" disabled={chi.length < 2} onClick={fai}>Fai il calendario</button>}
      </Gruppo>
      <Gruppo titolo="Un incontro in più" spiega="Per una finale, uno spareggio o una rivincita. Dà punti come gli altri e va in fondo alla fila.">
        <div className="riga">{scelta(a, setA, 'Primo', b)}<span>contro</span>{scelta(b, setB, 'Secondo', a)}</div>
        <button disabled={!a || !b} onClick={async () => { if (await comanda('aggiungi', { a, b })) fatto() }}>Aggiungi l'incontro</button>
      </Gruppo>
    </>
  )
}

function Scheda({ t, i, comanda }: { t: Torneo; i: Incontro; comanda: Comanda }) {
  const inCorso = t.stato.fase === 'gioco' && !t.stato.torna_il && i.id === t.attuale?.id
  const cambia = (lato: 'a' | 'b', chi: string) => comanda('cambia', { id: i.id, a: i.a, b: i.b, [lato]: chi })
  return (
    <>
      <Gruppo titolo={`${t.nome(i.a)} - ${t.nome(i.b)}`} spiega="Un risultato corretto qui rifà da solo classifica e punti.">
        <p>{i.stato === 'fatto' ? `${i.vincitore ? `Ha vinto ${t.nome(i.vincitore)}` : 'È finita pari'}, ${round(i, i.vincitore)}${i.a_mano ? '. Scritto a mano' : ''}` : i.stato === 'saltato' ? 'Saltato' : inCorso ? 'Si sta giocando' : 'Da fare'}</p>
        <Risultato i={i} t={t} comanda={comanda} />
        {i.stato === 'fatto' && <Conferma className="pericolo" testo="Da rigiocare" domanda="Butto il risultato?" fai={() => comanda('rigioca', { id: i.id })} />}
      </Gruppo>
      {i.stato !== 'fatto' && !inCorso && (
        <Gruppo titolo="Quando e chi" spiega="Il primo della fila è quello che si vede sul tabellone.">
          <button className="w98-principale" onClick={() => comanda('primo', { id: i.id })}>{i.stato === 'saltato' ? 'Rimettilo, per primo' : 'Fallo passare per primo'}</button>
          {i.stato === 'da_fare' && <>
            <button onClick={() => comanda('salta', { id: i.id })}>Saltalo</button>
            {(['a', 'b'] as const).map((l) => (
              <label key={l} className="fianco">Al posto di {t.nome(i[l])}
                <select value={i[l]} onChange={(e) => cambia(l, e.target.value)}>{t.persone.filter((p) => p.id !== i[l === 'a' ? 'b' : 'a']).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
            ))}
          </>}
        </Gruppo>
      )}
    </>
  )
}

function Impostazioni({ t, comanda }: { t: Torneo; comanda: Comanda }) {
  const accesso = useAccesso()
  const [url, setUrl] = useState<string | null>(null)
  const { punti_vittoria, punti_vittoria_stretta, punti_pari, pausa_s } = t.stato
  return (
    <>
      <Gruppo titolo="Regole" spiega="Se cambi i punti a torneo iniziato, si rifanno anche quelli già dati.">
        <Scelta nome="Vittoria 2-0" valori={[2, 3, 4, 5, 6]} attuale={punti_vittoria} fai={(v) => comanda('imposta', { punti_vittoria: v })} />
        <Scelta nome="Vittoria 2-1" valori={[2, 3, 4, 5, 6]} attuale={punti_vittoria_stretta} fai={(v) => comanda('imposta', { punti_vittoria_stretta: v })} />
        <Scelta nome="Pareggio" valori={[0, 1, 2, 3]} attuale={punti_pari} fai={(v) => comanda('imposta', { punti_pari: v })} />
        <Scelta nome="Pausa dopo" valori={[5, 10, 15, 20]} attuale={pausa_s} fai={(v) => comanda('imposta', { pausa_s: v })} scrivi={(v) => `${v} s`} />
      </Gruppo>
      <Gruppo titolo="Dove sta il gioco" spiega="L'indirizzo che dà Zan. Senza, il torneo va avanti coi risultati scritti da te.">
        <form className="riga" onSubmit={async (e) => { e.preventDefault(); if (await comanda('indirizzo', { url: url ?? '' })) setUrl(null) }}>
          <input value={url ?? accesso?.indirizzo ?? ''} onChange={(e) => setUrl(e.target.value)} placeholder="https://" aria-label="Indirizzo del gioco" autoCapitalize="none" autoComplete="off" />
          <button className="w98-principale" disabled={url === null}>Salva</button>
        </form>
      </Gruppo>
    </>
  )
}
