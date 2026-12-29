import { useEffect, useState, type CSSProperties } from 'react'
import { useFacce } from '../../comune/facce'
import { adesso } from '../../comune/orologio'
import { usePersone } from '../../comune/persone'
import { Palco } from '../../comune/Palco'
import { Cromo, Riquadro } from '../../comune/ps1/Ps1'
import { SchermoPs1 } from '../../comune/ps1/SchermoPs1'
import scena from '../../comune/ps1/scene/premio.webp'
import { Avviso, Finestra } from '../../comune/win98/Win98'
import { bip } from '../../tv/audio'
import { LIVELLI, conta, inPalio, insieme, nomePremio, useTombola, vale, type Chiamata, type Premio, type Tombola } from './motore'
import './tombola.css'

const CASSETTO = 'tv-tombola-viste'
/** Dopo un'attesa così lunga un evento non è più una notizia: resta nel riepilogo. I premi non scadono mai. */
const VECCHIA_MS = 15 * 60_000
const EVENTO_MS = 8_000
const PREMIO_MS = 11_000

type Cosa = { chiave: string; il: string; chiamata?: Chiamata; premi?: Premio[] }
/** In ordine: ogni evento e, subito dopo, i premi che ha fatto vincere. Chi fa terno dopo il primo sta già nell'annuncio dell'evento. */
function cose(t: Tombola): Cosa[] {
  return t.chiamate.flatMap((c) => [{ chiave: `c${c.id}`, il: c.il, chiamata: c }, ...LIVELLI.flatMap((l): Cosa[] => {
    const p = t.premi.filter((x) => x.livello === l && x.chiamata === c.id && (x.primo || l === 5))
    return p.length ? [{ chiave: `p${c.id}-${l}`, il: p[0].il, premi: p }] : []
  })])
}

/** Sopra a qualunque schermo della TV: un evento successo, poi chi ha vinto. Con `ferma` aspetta; se ce n'è più d'uno, in fila. */
export function TombolaInTv({ ferma, inScena }: { ferma: boolean; inScena?: (v: boolean) => void }) {
  const [t] = useTombola()
  const [viste, setViste] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(CASSETTO) ?? '[]') } catch { return [] } })
  const cosa = ferma || !t ? undefined : cose(t).find((c) => !viste.includes(c.chiave) && (c.premi || adesso() - Date.parse(c.il) < VECCHIA_MS))
  const chiave = cosa?.chiave
  const premio = !!cosa?.premi
  useEffect(() => { inScena?.(chiave !== undefined) }, [chiave, inScena])
  useEffect(() => {
    if (!chiave) return
    bip(premio ? 1320 : 660, premio ? 0.6 : 0.25)
    const fine = window.setTimeout(() => setViste((v) => {
      const nuove = [...v, chiave].slice(-200)
      try { localStorage.setItem(CASSETTO, JSON.stringify(nuove)) } catch { /* si rivedrà dopo una ricarica */ }
      return nuove
    }), premio ? PREMIO_MS : EVENTO_MS)
    return () => clearTimeout(fine)
  }, [chiave, premio])
  if (!cosa) return null
  return cosa.chiamata ? <Evento t={t!} c={cosa.chiamata} /> : <Vinto t={t!} premi={cosa.premi!} />
}

function Evento({ t, c }: { t: Tombola; c: Chiamata }) {
  const { nome } = usePersone()
  const palio = inPalio(t)
  const terni = t.premi.filter((p) => p.chiamata === c.id && p.livello === 2 && !p.primo && p.gacha).map((p) => nome(p.chi))
  return (
    <Palco className="sopra"><div className="w98 to-annuncio" role="status">
      <Finestra titolo="Tombola segreta: è successo!" icona="tombola" avviso
        stato={[`Chiamata ${t.chiamate.findIndex((x) => x.id === c.id) + 1}, ${c.da ? `segnalata da ${nome(c.da)}` : 'dalla regia'}`, palio ? `In palio: ${nomePremio(palio).toLowerCase()}` : 'Premi finiti']}>
        <Avviso icona="campana" lato={128} titolo={c.testo}>{c.quante ? `Casella segnata su ${conta(c.quante, 'cartella', 'cartelle')}. Guarda la tua.` : 'Non ce l\'aveva nessuno. Peccato.'}
          {terni.length > 0 && <><br />Primo terno, un gacha: {terni.length > 3 ? `in ${terni.length}` : insieme(terni)}.</>}</Avviso>
      </Finestra>
    </div></Palco>
  )
}

function Vinto({ t, premi }: { t: Tombola; premi: Premio[] }) {
  const { nome } = usePersone()
  const facce = useFacce()
  const nomi = premi.map((p) => nome(p.chi))
  const tutti = premi.every((p) => p.gacha)
  // In tanti i nomi vanno sotto le facce, più piccole.
  const tanti = premi.length > 4
  return (
    <SchermoPs1 sopra fondale={scena}>
      <Cromo className="to-premio">{nomePremio(premi[0].livello).toUpperCase()}!</Cromo>
      <div className={`to-vincenti ${tanti ? 'tanti' : ''}`} style={{ '--quanti': premi.length } as CSSProperties}>
        {premi.map((p, i) => { const f = facce?.[p.chi]; return <Riquadro key={p.id}>{f ? <img src={f.avatar ?? f.faccia} alt="" /> : <b>{nomi[i].charAt(0)}</b>}{tanti && <span>{nomi[i]}</span>}</Riquadro> })}
      </div>
      <Riquadro className="to-piede">
        <p>{premi[0].primo ? 'Tombola segreta' : 'Cartella piena anche qui: consolazione'}</p>
        <Cromo k="s" className={nomi.join().length > 26 ? 'lungo' : ''}>{tanti ? `In ${premi.length} a pari merito` : insieme(nomi)}</Cromo>
        <p className="to-vinto">{vale(t.stato, premi[0], tutti)}{premi.length > 1 && ' a testa'}</p>
      </Riquadro>
    </SchermoPs1>
  )
}
