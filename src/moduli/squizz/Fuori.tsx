import { useState } from 'react'
import { Icona } from '../../comune/win98/Win98'
import { Gruppo, Scelta } from '../../regia/Pezzi'
import type { Categoria } from './motore'

export type Scorta = { anno: number; categoria: Categoria; restano: number }

/** I Cartoni si vedono già, spenti finché il server non ne ha. */
const CATEGORIE: { id: Categoria; nome: string; icona: string; musica: boolean }[] = [
  { id: 'cultura', nome: 'Cultura', icona: 'punto', musica: false },
  { id: 'prezzi', nome: 'Ogay', icona: 'monete', musica: false },
  { id: 'hit', nome: 'Hit', icona: 'nota', musica: true },
  { id: 'cartoni', nome: 'Cartoni', icona: 'tv', musica: true },
  { id: 'videogiochi', nome: 'Videogiochi', icona: 'pad', musica: true },
]

/** Domande fuori serie: si sceglie da dove pescare, quali categorie (anche una sola) e quante. */
export function Fuori({ anno, scorte, brani, avvia }: { anno: number | null; scorte: Scorta[]; brani: boolean; avvia: (valori: { anno: number; quanti: number; categorie: Categoria[] }) => void }) {
  const [prese, setPrese] = useState<Categoria[]>([])
  const [quanti, setQuanti] = useState(10)
  const [tutti, setTutti] = useState(false)
  // Il 1989 è l'anno di prova: non ha domande di scorta.
  const conAnno = !!anno && anno > 1989
  const da = conAnno && !tutti ? anno : 0
  const restano = (c: (typeof CATEGORIE)[number]) => (c.musica && !brani ? 0 : scorte.find((s) => s.categoria === c.id && s.anno === (c.id === 'videogiochi' ? 1 : da))?.restano ?? 0)
  const scelte = CATEGORIE.filter((c) => prese.includes(c.id) && restano(c) > 0)
  const quante = Math.min(quanti, scelte.reduce((s, c) => s + restano(c), 0))
  const tasto = (c: (typeof CATEGORIE)[number]) => {
    const n = restano(c)
    return (
      <button key={c.id} disabled={!n} aria-pressed={n > 0 && prese.includes(c.id)} onClick={() => setPrese(prese.includes(c.id) ? prese.filter((x) => x !== c.id) : [...prese, c.id])}>
        <Icona nome={c.icona} /><span>{c.nome}<small>{n ? `restano ${n}` : c.id === 'cartoni' ? 'in arrivo' : c.musica && !brani ? 'manca la cartella' : 'finite'}</small></span>
      </button>
    )
  }
  return (
    <Gruppo titolo="Solo le categorie che vuoi" className="sq-fuori" spiega="Per una manche in più, in qualunque momento. Accendi una o più categorie: le domande escono mescolate. Con Tutti gli anni non si bruciano quelle degli anni ancora da giocare. I Videogiochi non danno punti.">
      <div className="scelta" role="group" aria-label="Da quale anno">
        <span>Da</span>
        <div>
          <button aria-pressed={da !== 0} disabled={!conAnno} onClick={() => setTutti(false)}>{conAnno ? `Solo ${anno}` : 'Un anno'}</button>
          <button aria-pressed={da === 0} onClick={() => setTutti(true)}>Tutti gli anni</button>
        </div>
      </div>
      <div className="sq-categorie due">{CATEGORIE.filter((c) => !c.musica).map(tasto)}</div>
      <p>Musica</p>
      <div className="sq-categorie">{CATEGORIE.filter((c) => c.musica).map(tasto)}</div>
      <Scelta nome="Quante" valori={[5, 10, 15, 25]} attuale={quanti} fai={setQuanti} />
      <button className="w98-principale" disabled={!quante} onClick={() => avvia({ anno: da, quanti: quante, categorie: scelte.map((c) => c.id) })}>
        {quante ? `Via: ${quante} di ${scelte.map((c) => c.nome).join(', ')}` : 'Accendi almeno una categoria'}
      </button>
    </Gruppo>
  )
}
