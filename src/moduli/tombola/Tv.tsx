import { useAdesso, oraItaliana } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { Fondo, T, entro } from '../../comune/televideo/Teletext'
import { Blocchi, Finestra, Icona, Spunta } from '../../comune/win98/Win98'
import { PaginaTv } from '../../tv/PaginaTv'
import { Schermo98 } from '../../tv/Schermo98'
import { alPremio, conta, inPalio, mancaA, nomePremio, useTombola, type Tombola } from './motore'
import './tombola.css'

/** La copia finta dura quanto basta a leggere le regole. */
const COPIA_MS = 9_000
const CONSEGNA_MS = 20_000
const PAGINA_MS = 12_000

/** In onda: prima la consegna, poi il riepilogo. La tombola va avanti anche quando la TV mostra altro. */
export default function Tv() {
  const [t] = useTombola()
  const ora = useAdesso(500)
  if (!t) return <PaginaTv pagina={250}><T r={11} centro tinta="ciano" doppia>Attendere, prego...</T></PaginaTv>
  const da = t.partita ? ora - Date.parse(t.partita.consegnata_il) : 0
  if (!t.partita || da < CONSEGNA_MS) return <Consegna t={t} da={t.partita ? da : null} />
  return t.chiamate.length && Math.floor(ora / PAGINA_MS) % 2 ? <Successi t={t} /> : <Riepilogo t={t} pagina={250} conto={t.chiamate.length ? '1/2' : undefined} />
}

function Consegna({ t, da }: { t: Tombola; da: number | null }) {
  const { persone, nome } = usePersone()
  const hanno = persone.filter((p) => t.segni.some((s) => s.chi === p.id))
  const fatte = da === null ? 0 : Math.min(hanno.length, Math.floor(da / COPIA_MS * (hanno.length + 1)))
  const finita = da !== null && fatte === hanno.length
  return (
    <Schermo98 attivita={{ icona: 'tombola', nome: 'Tombola' }}>
      <Finestra titolo="Consegna delle cartelle" icona="tombola" stato={['Chi arriva dopo riceve la sua appena entra', '15 caselle a testa']}>
        <div className="to-copia">
          <Icona nome="tombola" lato={128} />
          <div>
            <b>{da === null ? 'Tra poco arrivano le cartelle' : finita ? 'Fatto. La tua è sul telefono!' : 'Sto copiando le cartelle sui telefoni...'}</b>
            <Blocchi resta={da === null ? 0 : finita ? 1 : Math.min(1, da / COPIA_MS)} quanti={30} />
            <p>{da === null ? 'Tenete il telefono acceso.' : finita ? conta(hanno.length, 'cartella consegnata.', 'cartelle consegnate.') : `${fatte} di ${hanno.length}. Da: Regia. A: il telefono di ${nome(hanno[fatte]?.id)}`}</p>
          </div>
          <Icona nome="telefono" lato={128} />
        </div>
        <div className="to-due">
          <ul className="w98-incavo to-chi">{persone.slice(0, 16).map((p) => {
            const i = hanno.findIndex((h) => h.id === p.id)
            return <li key={p.id} className={da !== null && i < 0 ? 'dopo' : ''}><Spunta si={i >= 0 && i < fatte}>{da !== null && i < 0 ? `${p.nome}, dopo` : p.nome}</Spunta></li>
          })}</ul>
          <div className="w98-incavo to-regole">
            <p><Icona nome="attenzione" lato={64} /><span><b>Succede qualcosa?</b> Segnalalo dal telefono. Se la regia conferma, si segna da sola.</span></p>
            <p><Icona nome="punto" lato={64} /><span><b>Caselle col "?"</b> Si scoprono solo quando succede. Inutile chiedere.</span></p>
            <p><Icona nome="regalo" lato={64} /><span><b>Premi</b> Punti e lire, dall'ambo alla tombola. Metà a chi arriva dopo.{t.stato.gacha && ' Un gacha al tuo primo terno.'}</span></p>
          </div>
        </div>
      </Finestra>
    </Schermo98>
  )
}

/** Quanto manca a ognuno, senza dire cosa. È anche una pagina della classifica. */
export function Riepilogo({ t, pagina, conto }: { t: Tombola; pagina: number; conto?: string }) {
  const { nome } = usePersone()
  const palio = inPalio(t)
  const righe = t.segni.map((s) => ({ ...s, manca: palio && s.segnate < 15 ? mancaA(palio, s.fila, s.segnate) : 0, vinto: Math.max(0, ...t.premi.filter((p) => p.primo && p.chi === s.chi).map((p) => p.livello)) }))
    .sort((a, b) => a.manca - b.manca || b.segnate - a.segnate || nome(a.chi).localeCompare(nome(b.chi))).slice(0, 10)
  return (
    <PaginaTv pagina={pagina} className="classifica-tv">
      <Fondo r={1} righe={2} tinta="blu" />
      <T r={1} c={1} tinta="giallo" doppia come="h2">TOMBOLA SEGRETA</T>
      {conto && <T r={1} fine={39} doppia>{conto}</T>}
      <T r={3} c={12} tinta="ciano">Vinto</T><T r={3} fine={25} tinta="ciano">Segnate</T>
      {palio && <T r={3} fine={39} tinta="ciano">{alPremio(palio).replace(/^a/, 'A')}</T>}
      {righe.map((x, i) => (
        <span key={x.chi} className="classifica-riga">
          {i % 2 === 0 && <Fondo r={4 + i * 2} righe={2} tinta="notte" />}
          <T r={4 + i * 2} c={1} doppia>{entro(nome(x.chi), 10)}</T>
          {x.vinto > 0 && <T r={4 + i * 2} c={12} tinta="ciano" doppia>{nomePremio(x.vinto).toLowerCase()}</T>}
          <T r={4 + i * 2} fine={25} tinta="giallo" doppia>{`${x.segnate}/15`}</T>
          {palio && <T r={4 + i * 2} fine={39} tinta={x.manca < 2 ? 'verde' : 'bianco'} doppia>{!x.manca ? 'piena' : x.manca === 1 ? 'manca 1' : `mancano ${x.manca}`}</T>}
        </span>
      ))}
      <T r={24} tinta="magenta">{`Chiamate fatte: ${t.chiamate.length}`}</T>
      {conto && <T r={24} fine={40} tinta="giallo">segue</T>}
    </PaginaTv>
  )
}

/** Un testo oltre le 32 lettere va su due righe basse, uno più corto su una alta. */
function Testo({ r, children: t }: { r: number; children: string }) {
  if (t.length <= 32) return <T r={r} c={7} doppia>{t}</T>
  const a = t.lastIndexOf(' ', 32) > 0 ? t.lastIndexOf(' ', 32) : 32
  return <><T r={r} c={7}>{t.slice(0, a)}</T><T r={r + 1} c={7}>{entro(t.slice(a).trim(), 32)}</T></>
}

function Successi({ t }: { t: Tombola }) {
  const palio = inPalio(t)
  return (
    <PaginaTv pagina={250} className="classifica-tv">
      <Fondo r={1} righe={2} tinta="blu" />
      <T r={1} c={1} tinta="giallo" doppia come="h2">EVENTI SUCCESSI</T><T r={1} fine={39} doppia>2/2</T>
      <T r={3} c={1} tinta="ciano">Ora</T><T r={3} c={7} tinta="ciano">Cosa</T>
      {t.chiamate.slice(-10).reverse().map((c, i) => (
        <span key={c.id} className="classifica-riga">
          {i % 2 === 0 && <Fondo r={4 + i * 2} righe={2} tinta="notte" />}
          <T r={4 + i * 2} c={1} tinta="verde" doppia>{oraItaliana(Date.parse(c.il))}</T>
          <Testo r={4 + i * 2}>{c.testo}</Testo>
        </span>
      ))}
      <T r={24} tinta="magenta">Il resto è segreto</T>
      {palio && <T r={24} fine={40} tinta="giallo">{`In palio: ${nomePremio(palio).toLowerCase()}`}</T>}
    </PaginaTv>
  )
}
