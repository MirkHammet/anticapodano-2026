import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useClassifica } from '../../comune/serata'
import { adesso } from '../../comune/orologio'
import { useEffetto } from '../../comune/suono'
import { Avviso, Blocchi, Finestra, Icona, Spunta } from '../../comune/win98/Win98'
import { Schermo98 } from '../../tv/Schermo98'
import { useDiceInGioco } from '../../tv/occupata'
import { PaginaTv } from '../../tv/PaginaTv'
import { Fondo, T, entro } from '../../comune/televideo/Teletext'
import { useFacce } from '../../comune/facce'
import { Ordine, Testa, inOrdine } from './Ordine'
import { Contanti } from './Contanti'
import { Esatto } from './Esatto'
import { esatto, nomeAnno, nomePosizione, senzaPunti, soluzione, useClassificaAnno, useImmagine, useMigliori, useSquizz } from './motore'
import { useAnnunciaEstratti, useEstratto } from './estratti'
import { CITAZIONE, Cruscotto, LETTERE, Lettore, iconaRound, inSerie, nomeSquizz, testoRound, titoloRound } from './Pezzi'
import './squizz.css'

const MENU = ['Gioco', 'Visualizza', '?']
const PAGINA_MS = 9_000

export default function Tv() {
  const { stato, round, fase, secondi, resta } = useSquizz(0)
  const persone = useClassifica()
  const immagine = useImmagine(round)
  useAnnunciaEstratti()
  const { manca } = useEstratto(round, fase)
  const facce = useFacce()
  const aEsito = fase === 'esito'
  useDiceInGioco(!!round && ['pronti', 'rispondi', 'conti', 'esito'].includes(fase))
  useEffetto(stato ? round && fase === 'pronti' ? round.id : null : undefined, 'domanda')
  useEffetto(stato ? round && fase === 'rispondi' && secondi <= 5 ? `${round.id} ${secondi}` : null : undefined, 'tic')
  useEffetto(stato ? round && fase === 'conti' && round.risposto.length < (persone?.length ?? 0) ? round.id : null : undefined, 'tempo')
  useEffetto(stato ? round && aEsito ? round.id : null : undefined, () => {
    const giusti = (round!.esiti ?? []).filter((e) => e.ok)
    return giusti.some((e) => esatto(round!, e)) ? 'esatto' : giusti.length ? 'giusta' : 'nessuno'
  })
  const anno = useClassificaAnno(round?.anno ?? null, aEsito, aEsito ? round : null)
  const totali = useMemo(() => anno ? new Map(anno.map((r) => [r.p, r.punti])) : undefined, [anno])
  const nome = (id: string) => persone?.find((p) => p.profilo_id === id)?.nome ?? '...'

  if (stato && fase === 'fine') return <Fine anno={stato.anno!} persone={persone ?? []} nome={nome} />
  const titolo = stato ? nomeSquizz(stato.anno) : 'Squizz'
  const messaggio = (icona: string, testo: string, sotto?: ReactNode) => (
    <Schermo98 attivita={{ icona: 'punto', nome: titolo }}>
      <div className="centrato"><Finestra titolo={titolo} icona="punto" avviso className="sq-avviso"><Avviso icona={icona} titolo={testo}>{sotto}</Avviso></Finestra></div>
    </Schermo98>
  )
  if (!stato) return messaggio('orologio', 'Attendere, prego...')
  if (!round || fase === 'fermo') return messaggio('telefono', 'Telefoni in mano', 'La prima domanda sta per arrivare.')
  if (fase === 'pausa') return messaggio('info', 'Squizz in pausa', 'Si riparte da qui.')
  if (fase === 'annullata') return messaggio('no', 'Domanda annullata', 'Non vale per nessuno.')

  const esito = fase === 'esito'
  const bravi = (round.esiti ?? []).filter((e) => e.ok)
  const esatti = esito ? (round.esiti ?? []).filter((e) => esatto(round, e)).map((e) => nome(e.p)) : []
  const righe = esito ? inOrdine(round, persone ?? []) : []
  const quante = inSerie(round, stato)
  const prossima = stato.prossimo_il && stato.attivo ? Math.max(0, Math.ceil((Date.parse(stato.prossimo_il) - adesso()) / 1000)) : null
  const mancano = persone?.filter((p) => !round.risposto.includes(p.profilo_id)).map((p) => p.nome) ?? []
  const presa = bravi.length === 0 ? 'Non l\'ha azzeccata nessuno' : bravi.length === 1 ? 'L\'ha presa solo una persona' : `L'hanno presa in ${bravi.length}`
  const piede = esito ? (prossima !== null ? `La prossima tra ${prossima} s` : 'Per ora ci fermiamo qui')
    : manca ? 'Estratto non trovato: la regia può annullare la domanda'
      : fase === 'pronti' ? 'Leggete bene, si risponde tra un attimo'
        : fase === 'conti' ? (mancano.length ? 'Tempo scaduto' : 'Hanno risposto tutti') : mancano.length ? `Mancano: ${mancano.join(', ')}` : 'Hanno risposto tutti'
  const brano = ['brano', 'cartone', 'videogioco', 'colonna'].includes(round.tipo)
  const cruscotto = <Cruscotto risposte={esito ? bravi.length : round.risposto.length} secondi={esito ? prossima : fase === 'pronti' ? stato.tempo_s : secondi} fase={fase} bene={bravi.length > 0} alto={66}
    didascalie={esito ? ['l\'hanno presa', prossima === null ? '' : 'prossima domanda'] : ['hanno risposto', 'secondi rimasti']} />
  const tempo = <Blocchi className="sq-tempo" resta={fase === 'pronti' ? 1 : resta} quanti={26} poco={fase === 'rispondi' && secondi <= 5} />

  return (
    <Schermo98 attivita={{ icona: iconaRound(round), nome: titoloRound(round) }}>
      <Finestra className={esito ? 'sq-tv sq-finita' : 'sq-tv'} icona={iconaRound(round)} menu={MENU} stato={[piede, ...(esito && round.tipo !== 'prezzo' ? [presa] : []), ...((round.anno_vero ?? 0) > 1 ? [`Dal ${round.anno_vero}`] : []), ...(senzaPunti(round.anno) || round.tipo === 'videogioco' ? ['Senza punti'] : [])]}
        titolo={`${titoloRound(round)} - ${nomePosizione(round.posizione, round.anno)}${quante ? ` di ${quante}` : ''}`}>
        {brano && !esito ? (
          <div className="sq-musica"><Lettore round={round} /><div>{cruscotto}<p className="sq-domanda">{round.testo}</p><p>Si sente solo dalla TV. Rispondi dal telefono.</p></div></div>
        ) : !esito && cruscotto}
        {round.tipo === 'prezzo' ? (
          <div className="sq-prezzare">
            {esito ? (
              <div className="sq-prezzato">
                <div className="w98-incavo sq-oggetto-riquadro">{immagine ? <img className="sq-oggetto" src={immagine} alt="" /> : <span className="sq-oggetto sq-mistero" aria-hidden>?</span>}</div>
                <p className="sq-domanda">{round.testo}</p>
                <p className="sq-costava">Costava <span className="w98-incavo">{soluzione(round)}</span></p>
                <Contanti valore={Number(round.soluzione)} anno={round.anno_vero ?? round.anno} largo={420} />
                {/* Il festeggiamento sta solo su questa colonna: la classifica accanto deve restare leggibile. */}
                {esatti.length > 0 && <Esatto key={round.id} chi={esatti.length > 3 ? `In ${esatti.length}!` : esatti.join(', ')} premio={`${senzaPunti(round.anno) ? '' : '+1 punto e '}15.000 lire`} />}
              </div>
            ) : <div className="w98-incavo sq-oggetto-riquadro">{immagine ? <img className="sq-oggetto" src={immagine} alt="" /> : <span className="sq-oggetto sq-mistero" aria-hidden>?</span>}</div>}
            {esito ? (
              <div className="w98-incavo sq-tabella"><Ordine round={round} righe={righe} facce={facce} totali={totali} /></div>
            ) : (
              <div>
                <p className="sq-blu">Quanto costava?</p>
                <p className="sq-domanda">{round.testo}</p>
                <p className="sq-istruzioni"><Icona nome="telefono" lato={64} /><span>Scrivi il prezzo in lire sul telefono.<br />I più vicini prendono punti.</span></p>
                <div className="sq-presenti">{persone?.map((p) => <Spunta key={p.profilo_id} si={round.risposto.includes(p.profilo_id)}>{p.nome}</Spunta>)}</div>
              </div>
            )}
          </div>
        ) : (!brano || esito) && (
          <>
            {round.tipo === 'citazione' && !esito && <p className="sq-blu sq-cerca">{CITAZIONE}</p>}
            <p className={`sq-domanda ${round.testo.length > 105 ? 'lunga' : ''}`}>{testoRound(round)}</p>
          </>
        )}
        {!esito && tempo}
        {round.opzioni && (
          <ol className={`sq-opzioni ${round.opzioni.some((o) => o.length > 32) ? 'fitte' : ''}`}>
            {round.opzioni.map((testo, i) => {
              const giusta = esito && round.giusta === i + 1
              return (
                <li key={i} className={esito ? (giusta ? 'giusta' : 'spenta') : ''}>
                  <Icona nome={giusta ? 'ok' : `lettera_${LETTERE[i]}`} lato={esito ? 40 : 60} /><span>{testo}</span>
                  {esito && <div className="sq-scelti">{righe.filter((r) => r.esito?.scelta === i + 1).map((r, n) => <Testa key={r.profilo_id} faccia={facce?.[r.profilo_id]} nome={r.nome} ritardo={0.3 + n * 0.25} />)}</div>}
                </li>
              )
            })}
          </ol>
        )}
        {esito && round.tipo !== 'prezzo' && (
          <div className="w98-incavo sq-tabella sq-due">
            {[righe.slice(0, 5), righe.slice(5)].map((meta, i) => meta.length > 0 && <Ordine key={i} round={round} righe={meta} facce={facce} totali={totali} />)}
          </div>
        )}
      </Finestra>
    </Schermo98>
  )
}

/** Fine della serie, in Televideo: tutti e dieci, poi i migliori per categoria. */
function Fine({ anno, persone, nome }: { anno: number; persone: { profilo_id: string }[]; nome: (id: string) => string }) {
  const righe = useClassificaAnno(anno, true)
  const migliori = useMigliori(anno, true)
  const [giro, setGiro] = useState(0)
  useEffect(() => { const t = window.setInterval(() => setGiro((g) => g + 1), PAGINA_MS); return () => clearInterval(t) }, [])
  // Tutti e dieci, anche chi non ha risposto a niente.
  const tutti = righe && [...righe, ...persone.filter((p) => !righe.some((r) => r.p === p.profilo_id)).map((p) => ({ p: p.profilo_id, punti: 0, giuste: 0 }))]
  const senza = senzaPunti(anno), pagine = migliori.length ? 2 : 1, n = giro % pagine
  return (
    <PaginaTv pagina={319} className="sq-fine">
      <Fondo r={1} righe={2} tinta="blu" />
      <T r={1} c={1} tinta="giallo" doppia come="h2">{`SQUIZZ ${nomeAnno(anno)}`}</T>
      <T r={1} fine={39} doppia>{senza ? 'SENZA PUNTI' : `${n ? 'I MIGLIORI' : 'FINALE'}${pagine > 1 ? ` ${n + 1}/${pagine}` : ''}`}</T>
      {n === 0 ? (
        <>
          <T r={3} c={4} tinta="ciano">Giocatore</T><T r={3} fine={30} tinta="ciano">Giuste</T>{!senza && <T r={3} fine={39} tinta="ciano">Punti</T>}
          {tutti?.slice(0, 10).map((r, i) => (
            <span key={r.p}>
              {i % 2 === 0 && <Fondo r={4 + i * 2} righe={2} tinta="notte" />}
              <T r={4 + i * 2} fine={2} tinta="verde" doppia>{i + 1}</T>
              <T r={4 + i * 2} c={4} tinta={i ? 'bianco' : 'giallo'} doppia>{entro(nome(r.p), 19)}</T>
              <T r={4 + i * 2} fine={30} tinta="ciano" doppia>{r.giuste}</T>
              {!senza && <T r={4 + i * 2} fine={39} tinta="giallo" doppia>{r.punti}</T>}
            </span>
          ))}
        </>
      ) : migliori.slice(0, 4).map((m, i) => (
        <span key={m.categoria}>
          <Fondo r={4 + i * 5} tinta="notte" /><T r={4 + i * 5} c={1} tinta="ciano">{m.categoria.replace('Migliore in ', '').toUpperCase()}</T>
          <T r={5.4 + i * 5} c={1} doppia>{entro(nome(m.p), 28)}</T><T r={5.4 + i * 5} fine={39} tinta="giallo" doppia>{`+${m.punti}`}</T>
        </span>
      ))}
      <T r={24} tinta="magenta">{senza ? 'Giocato per la gloria' : 'Punti dentro l\'anno, poi in classifica'}</T>
    </PaginaTv>
  )
}
