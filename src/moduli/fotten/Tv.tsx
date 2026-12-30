import { useEffect } from 'react'
import { useAdesso } from '../../comune/orologio'
import { useEffetto } from '../../comune/suono'
import { Palco } from '../../comune/Palco'
import { Cromo } from '../../comune/ps1/Ps1'
import { useSerata } from '../../comune/serata'
import { Fondo, T, entro } from '../../comune/televideo/Teletext'
import { PaginaTv } from '../../tv/PaginaTv'
import { supabase } from '../../comune/supabase'
import { Gioco } from './Gioco'
import { useAccesso, useTorneo, type Torneo } from './motore'
import { usePonte } from './ponte'
import { Versus, useVersus } from './Versus'
import './fotten.css'

/** Il gioco resta acceso sotto; tra un incontro e l'altro lo coprono il tabellone e la VS. */
export default function Tv() {
  const t = useTorneo()
  const accesso = useAccesso()
  const { vivo } = usePonte()
  const { serata } = useSerata()
  useRitorno(t)
  const pronti = [t?.attuale?.pronto_a, t?.attuale?.pronto_b].filter(Boolean).length
  useEffetto(t ? t.attuale && `${t.attuale.id} ${t.attuale.tentativo} ${pronti}` : undefined, () => (pronti ? 'pronto' : null))
  useEffetto(t ? t.finito && t.stato.fase === 'tabellone' ? `${t.fatti.length} ${t.primi.map((p) => p.id)}` : null : undefined, 'campione')
  if (!t || !accesso) return <PaginaTv pagina={700}><T r={11} centro tinta="ciano" doppia>Attendere, prego...</T></PaginaTv>
  const { indirizzo } = accesso
  const inGioco = t.stato.fase === 'gioco'
  return (
    <div className="ft-tv">
      {indirizzo && <Gioco torneo={t} accesso={{ ...accesso, indirizzo }} />}
      {!(inGioco && vivo) && <div className="ft-sopra">{inGioco ? <InCorso t={t} aspetta={!!indirizzo} /> : <Pausa key={`${t.fatti.length}.${t.attuale?.id}`} t={t} />}</div>}
      {/* Sopra il gioco solo l'anno, in basso al centro: barre, tempo e avvisi di Fotten stanno in alto. */}
      {inGioco && vivo && serata?.anno && <Palco className="sopra"><div className="ps1 ft-anno"><Cromo k="i" className="tv-anno ps1-anno">{serata.anno}</Cromo></div></Palco>}
    </div>
  )
}

/** Tabellone e VS a turno. Dopo ogni risultato, o se cambia chi gioca, si ricomincia dal tabellone. */
function Pausa({ t }: { t: Torneo }) {
  const incontro = useVersus(t)
  // La VS torna ogni mezzo minuto: la sfida si sente solo la prima volta.
  useEffetto(incontro && incontro.id, 'sfida')
  return incontro ? <Versus t={t} incontro={incontro} /> : <Tabellone t={t} />
}

/** Finita la pausa dopo un risultato si torna al tabellone: lo decide il server, qui glielo si ricorda. */
function useRitorno(t: Torneo | null) {
  const ora = useAdesso(1_000)
  const torna = t?.stato.fase === 'gioco' && t.stato.torna_il ? Date.parse(t.stato.torna_il) : null
  const ricarica = t?.ricarica
  useEffect(() => {
    if (torna !== null && ora > torna) supabase.rpc('fotten_avanza').then(ricarica, () => undefined)
  }, [ora, torna, ricarica])
}

const segno = (n: number) => (n > 0 ? `+${n}` : String(n))
const RIGA = 1.5
const PRIMA = 9

function Tabellone({ t }: { t: Torneo }) {
  const { attuale, righe, nome, primi, daFare } = t
  const passo = Math.min(RIGA, (24 - PRIMA) / Math.max(1, righe.length))
  const dopo = daFare.filter((i) => i.id !== attuale?.id)[0]
  const manca = attuale && (attuale.pronto_a ? (attuale.pronto_b ? null : attuale.b) : attuale.pronto_b ? attuale.a : null)
  return (
    <PaginaTv pagina={700}>
      <Fondo r={1} righe={2} tinta="rosso" />
      <T r={1} c={1} tinta="giallo" doppia come="h2">TORNEO DI FOTTEN</T>
      {attuale && <T r={1} fine={39} doppia>{`${t.numero(attuale)}/${t.quanti}`}</T>}
      {attuale ? <>
        <T r={3} centro tinta="ciano">Prossimo incontro</T>
        <Sfida r={4} a={nome(attuale.a)} b={nome(attuale.b)} />
        <T r={6.25} centro tinta="verde" className={attuale.pronto_a && attuale.pronto_b ? 'ft-lampeggia' : ''}>
          {attuale.pronto_a && attuale.pronto_b ? 'Pronti, si parte' : manca ? `Manca solo ${entro(nome(manca), 14)}` : 'Rispondete dal telefono'}</T>
      </> : primi.length ? <>
        <T r={3} centro tinta="ciano">{primi.length === 1 ? 'Vince il torneo' : 'Pari merito'}</T>
        <T r={4} centro tinta="giallo" doppia>{entro(primi.map((p) => p.nome).join(' e ').toUpperCase(), 38)}</T>
        <T r={6.25} centro tinta="verde">{primi.length === 1 ? 'Gli altri hanno preso le botte' : 'Qui ci vuole lo spareggio'}</T>
      </> : <T r={4} centro doppia>Il calendario non c'è ancora</T>}
      {righe.length > 0 && <Fondo r={7.6} righe={1.2} tinta="blu" />}
      {righe.length > 0 && [['Fatti', 22], ['Vinti', 27.5], ['Round', 33.5], ['Punti', 39.5]].map(([titolo, fine]) => <T key={titolo} r={7.7} fine={fine as number} tinta="ciano">{titolo}</T>)}
      {righe.map((r, i) => {
        const y = PRIMA + i * passo
        const chiamato = attuale && [attuale.a, attuale.b].includes(r.id)
        return (
          <span key={r.id}>
            {i % 2 === 0 && <Fondo r={y} righe={passo} tinta="notte" />}
            <T r={y + 0.2} fine={2} tinta="verde">{t.fatti.length ? r.posto : '-'}</T>
            <T r={y + 0.2} c={3} tinta={chiamato ? 'giallo' : 'bianco'}>{entro(r.nome, 13)}</T>
            <T r={y + 0.2} fine={22}>{`${r.giocate}/${r.totali}`}</T>
            <T r={y + 0.2} fine={27.5} tinta="verde">{r.vinte}</T>
            <T r={y + 0.2} fine={33.5} tinta={r.round > 0 ? 'verde' : r.round < 0 ? 'rosso' : 'bianco'}>{segno(r.round)}</T>
            <T r={y + 0.2} fine={39.5} tinta="giallo">{r.punti}</T>
          </span>
        )
      })}
      <T r={24} tinta="magenta">{dopo ? entro(`Poi: ${entro(nome(dopo.a), 15)} contro ${entro(nome(dopo.b), 15)}`, 40) : attuale ? 'È l\'ultimo incontro' : 'Si aggiorna da solo'}</T>
    </PaginaTv>
  )
}

/** I due nomi con in mezzo "contro", sempre centrato. */
function Sfida({ r, a, b }: { r: number; a: string; b: string }) {
  return <>
    <T r={r} fine={16} tinta="giallo" doppia>{entro(a.toUpperCase(), 15)}</T>
    <T r={r} centro doppia>contro</T>
    <T r={r} c={24} tinta="giallo" doppia>{entro(b.toUpperCase(), 15)}</T>
  </>
}

/** Si gioca ma il riquadro del gioco non c'è o non risponde: il torneo va avanti lo stesso, coi risultati scritti dalla regia. */
function InCorso({ t, aspetta }: { t: Torneo; aspetta: boolean }) {
  const { attuale, nome, stato } = t
  return (
    <PaginaTv pagina={701}>
      <Fondo r={1} righe={2} tinta="rosso" />
      <T r={1} c={1} tinta="giallo" doppia come="h2">{stato.libera ? 'PARTITA LIBERA' : 'SI COMBATTE'}</T>
      {attuale && <T r={7} centro tinta="ciano">{`Incontro ${t.numero(attuale)} di ${t.quanti}`}</T>}
      {attuale ? <Sfida r={10} a={nome(attuale.a)} b={nome(attuale.b)} /> : <T r={10} centro tinta="giallo" doppia>Gioca chi vuole</T>}
      <T r={15} centro tinta="verde">{aspetta ? 'Fotten si sta accendendo...' : stato.libera ? 'Senza punti' : 'Il risultato lo scrive la regia'}</T>
    </PaginaTv>
  )
}
