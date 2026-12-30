import { useFonte } from '../comune/diretta'
import { movimenti, perVoce } from '../comune/lire'
import { useSessione } from '../comune/sessione'
import { Finestra } from '../comune/win98/Win98'
import { migliaia } from '../moduli/squizz/motore'
import type { Conto } from './Conto'

const conSegno = (n: number) => `${n < 0 ? '-' : '+'}${migliaia(Math.abs(n))}`

/** Da dove arrivano le lire che si hanno in tasca, e dove sono finite le altre. */
export function Lire({ conto }: { conto: Conto }) {
  const { profilo } = useSessione()
  const [tutti] = useFonte(movimenti)
  const miei = tutti?.filter((m) => m.chi === profilo?.id)
  return (
    <Finestra titolo="Le mie lire" icona="monete" className="regole">
      <p>In tasca hai <b className="lire">{conto.lire ?? '...'} lire</b>.</p>
      {!miei ? <p>Attendere, prego...</p> : (
        <dl className="w98-incavo">
          <div><dt>Partenza, uguale per tutti</dt><dd>100.000</dd></div>
          {perVoce(miei).map((v) => <div key={v.voce}><dt>{v.voce}{v.volte > 1 && ` (${v.volte} volte)`}</dt><dd className={v.lire < 0 ? 'meno' : ''}>{conSegno(v.lire)}</dd></div>)}
        </dl>
      )}
      {miei?.length === 0 && <p>Finora non ne hai vinte né spese. In "Come si vince" c'è scritto come si fanno.</p>}
    </Finestra>
  )
}
