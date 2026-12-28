import type { Serata } from './tipi'
import { mancano } from './orologio'
import { Cifroni } from './Cifroni'

const PRIMA_S = 60
const DOPO_MS = 3 * 60_000

/** L'ultimo minuto e i primi tre dell'anno nuovo prendono lo schermo da soli, qualunque modulo sia in onda. */
export function inFinale(serata: Serata, ora: number): boolean {
  if (!serata.finale_attivo) return false
  const differenza = new Date(serata.mezzanotte).getTime() - ora
  return differenza <= PRIMA_S * 1000 && differenza > -DOPO_MS
}

export function Finale({ serata, ora }: { serata: Serata; ora: number }) {
  const { totale_s } = mancano(serata.mezzanotte, ora)
  const prova = serata.prova && <p className="in-prova">MODALITÀ TEST</p>
  if (totale_s > 0) {
    return (
      <div className={`finale ${totale_s <= 10 ? 'finale-ultimi' : ''}`}>
        {prova}
        {totale_s > 10 && <p className="ciano">MANCANO ALLA MEZZANOTTE</p>}
        <Cifroni key={totale_s <= 10 ? totale_s : 'minuto'} testo={String(totale_s)} className="giallo" />
      </div>
    )
  }
  return (
    <div className="finale finale-duemila">
      {prova}
      <p className="ciano">ULTIM'ORA</p>
      <Cifroni testo="2000" className="giallo" />
      <p className="verde">BUON ANNO, DISAGIATI</p>
    </div>
  )
}
