import { Fondo, T } from '../../comune/televideo/Teletext'
import { PaginaTv } from '../../tv/PaginaTv'
import { aCapo, useTutorial } from './motore'
import { PAGINE } from './testi'

const NUMERO = 120
/** Righe del foglio tra il titolo e il piede. */
const DA = 4
const RIGHE = 20
const LARGO = 37

/** Una frase per riga, alta il doppio: si legge dal divano. Più la pagina è corta, più le frasi respirano. */
export default function Tv() {
  const pagina = useTutorial()
  if (!pagina) return <PaginaTv pagina={NUMERO}><T r={11} centro tinta="ciano" doppia>Attendere, prego...</T></PaginaTv>
  const { titolo, righe } = PAGINE[pagina - 1]
  const frasi = righe.map((x) => aCapo(x, LARGO))
  const aria = Math.min(1, (RIGHE - 2 * frasi.flat().length) / frasi.length)
  let r = DA
  return (
    <PaginaTv pagina={NUMERO} className="tutorial-tv">
      <Fondo r={1} righe={2} tinta="blu" />
      <T r={1} c={1} tinta="giallo" doppia come="h2">{titolo}</T>
      {frasi.map((pezzi, i) => {
        const sopra = r
        r += 2 * pezzi.length + aria
        return (
          <span key={i} className="tutorial-frase">
            {i % 2 === 0 && <Fondo r={sopra} righe={2 * pezzi.length + aria} tinta="notte" />}
            {pezzi.map((x, k) => <T key={k} r={sopra + aria / 2 + 2 * k} c={2} doppia>{x}</T>)}
          </span>
        )
      })}
      <T r={24} c={1} tinta="magenta">Come funziona</T>
      <T r={24} fine={39} tinta="giallo">{`${pagina}/${PAGINE.length}`}</T>
    </PaginaTv>
  )
}
