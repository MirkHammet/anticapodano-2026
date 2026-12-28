import { useEffect, useState, type ReactNode } from 'react'
import { useClassifica } from '../../comune/serata'
import { adesso } from '../../comune/orologio'
import { Avviso, Blocchi, Finestra, Icona, Spunta } from '../../comune/win98/Win98'
import { Schermo98 } from '../../tv/Schermo98'
import { PaginaTv } from '../../tv/PaginaTv'
import { Fondo, T, entro } from '../../comune/televideo/Teletext'
import { Contanti } from './Contanti'
import { migliaia, nomeAnno, nomePosizione, senzaPunti, soluzione, useClassificaAnno, useImmagine, useMigliori, useSquizz, type Round } from './motore'
import { useAnnunciaEstratti, useEstratto } from './estratti'
import { Cruscotto, LETTERE, Lettore, iconaRound, inSerie, nomeSquizz, secondiPrecisi, testoRound, titoloRound } from './Pezzi'
import './squizz.css'

const MENU = ['Gioco', 'Visualizza', '?']
const PAGINA_MS = 9_000

export default function Tv() {
  const { stato, round, fase, secondi, resta } = useSquizz(0)
  const persone = useClassifica()
  const immagine = useImmagine(round)
  useAnnunciaEstratti()
  const { manca } = useEstratto(round, fase)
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
  const esiti = round.esiti ?? []
  const bravi = esiti.filter((e) => e.ok).sort((a, b) => a.ms - b.ms)
  const quante = inSerie(round, stato)
  const prossima = stato.prossimo_il && stato.attivo ? Math.max(0, Math.ceil((Date.parse(stato.prossimo_il) - adesso()) / 1000)) : null
  const mancano = persone?.filter((p) => !round.risposto.includes(p.profilo_id)).map((p) => p.nome) ?? []
  const piede = esito ? (prossima !== null ? 'La prossima parte da sola' : 'Per ora ci fermiamo qui')
    : manca ? 'Estratto non trovato: la regia può annullare la domanda'
      : fase === 'pronti' ? 'Leggete bene, si risponde tra un attimo'
        : fase === 'conti' ? 'Tempo scaduto' : mancano.length ? `Mancano: ${mancano.join(', ')}` : 'Hanno risposto tutti'
  const brano = ['brano', 'cartone', 'videogioco'].includes(round.tipo)
  const cruscotto = <Cruscotto risposte={esito ? bravi.length : round.risposto.length} secondi={esito ? prossima : fase === 'pronti' ? stato.tempo_s : secondi} fase={fase} bene={bravi.length > 0} alto={66}
    didascalie={esito ? ['l\'hanno presa', prossima === null ? '' : 'prossima domanda'] : ['hanno risposto', 'secondi rimasti']} />
  const tempo = <Blocchi className="sq-tempo" resta={fase === 'pronti' ? 1 : resta} quanti={26} poco={fase === 'rispondi' && secondi <= 5} />

  return (
    <Schermo98 attivita={{ icona: iconaRound(round), nome: titoloRound(round) }}>
      <Finestra className="sq-tv" icona={iconaRound(round)} menu={MENU} stato={[piede, ...((round.anno_vero ?? 0) > 1 ? [`Dal ${round.anno_vero}`] : []), ...(senzaPunti(round.anno) || round.tipo === 'videogioco' ? ['Senza punti'] : [])]}
        titolo={`${titoloRound(round)} - ${nomePosizione(round.posizione, round.anno)}${quante ? ` di ${quante}` : ''}`}>
        {brano && !esito ? (
          <div className="sq-musica"><Lettore round={round} /><div>{cruscotto}<p className="sq-domanda">{round.testo}</p><p>Si sente solo dalla TV. Rispondi dal telefono.</p></div></div>
        ) : cruscotto}
        {round.tipo === 'prezzo' ? (
          <div className="sq-prezzare">
            <div className="w98-incavo sq-oggetto-riquadro">{immagine ? <img className="sq-oggetto" src={immagine} alt="" /> : <span className="sq-oggetto sq-mistero" aria-hidden>?</span>}</div>
            {esito ? (
              <div>
                <p className="sq-domanda">{round.testo}</p>
                <p className="sq-costava">Costava <span className="w98-incavo">{soluzione(round)}</span></p>
                <Contanti valore={Number(round.soluzione)} anno={round.anno_vero ?? round.anno} />
              </div>
            ) : (
              <div>
                <p className="sq-blu">Quanto costava?</p>
                <p className="sq-domanda">{round.testo}</p>
                <p className="sq-istruzioni"><Icona nome="telefono" lato={64} /><span>Scrivi il prezzo in lire sul telefono.<br />I più vicini prendono punti.</span></p>
                <div className="sq-presenti">{persone?.map((p) => <Spunta key={p.profilo_id} si={round.risposto.includes(p.profilo_id)}>{p.nome}</Spunta>)}</div>
              </div>
            )}
          </div>
        ) : (!brano || esito) && <p className="sq-domanda">{testoRound(round)}</p>}
        {round.tipo === 'prezzo' && esito && <Vicini round={round} nome={nome} />}
        {!esito && tempo}
        {round.opzioni && (
          <ol className="sq-opzioni">
            {round.opzioni.map((testo, i) => {
              const giusta = esito && round.giusta === i + 1
              return (
                <li key={i} className={esito ? (giusta ? 'giusta' : 'spenta') : ''}>
                  <Icona nome={giusta ? 'ok' : `lettera_${LETTERE[i]}`} lato={giusta ? 64 : 60} /><span>{testo}</span>
                  {esito && <b className="sq-quanti">{esiti.filter((e) => e.scelta === i + 1).length || ''}</b>}
                </li>
              )
            })}
          </ol>
        )}
        {esito && round.tipo !== 'prezzo' && (
          <div className="w98-incavo sq-esito">
            {bravi.length ? (
              <>
                <div>
                  <b>{bravi.length === 1 ? 'L\'ha presa solo' : `L'hanno presa in ${bravi.length}`}</b>
                  <p>{bravi.map((e) => `${nome(e.p)}${!senzaPunti(round.anno) && e.punti > 0 ? ` +${e.punti}` : ''}`).join(', ')}</p>
                </div>
                <div className="destra"><p>Il più veloce</p><b>{nome(bravi[0].p)}, {secondiPrecisi(bravi[0].ms)}</b></div>
              </>
            ) : <div><b>Non l'ha azzeccata nessuno</b><p>Zero risposte giuste su {esiti.length}.</p></div>}
          </div>
        )}
      </Finestra>
    </Schermo98>
  )
}

/** Chi ha scritto cosa, dal più vicino al più lontano: cinque per colonna. */
function Vicini({ round, nome }: { round: Round; nome: (id: string) => string }) {
  const giusto = Number(round.soluzione)
  const scritti = (round.esiti ?? []).filter((e) => e.valore !== null).sort((a, b) => Math.abs(a.valore! - giusto) - Math.abs(b.valore! - giusto) || a.ms - b.ms)
  if (!scritti.length) return <p className="sq-vicini">Non ha scritto niente nessuno.</p>
  const punti = !senzaPunti(round.anno)
  return (
    <div className="sq-vicini">
      {[scritti.slice(0, 5), scritti.slice(5)].map((colonna, c) => colonna.length > 0 && (
        <div className="w98-elenco" key={c}><table><tbody>
          {colonna.map((e, i) => <tr key={e.p} className={c + i === 0 ? 'io' : ''}><td>{c * 5 + i + 1}. {nome(e.p)}</td><td className="destra">{migliaia(e.valore!)}</td>{punti && <td className="destra sq-punti">{e.punti ? `+${e.punti}` : ''}</td>}</tr>)}
        </tbody></table></div>
      ))}
    </div>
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
