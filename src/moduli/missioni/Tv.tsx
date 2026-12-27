import { supabase } from '../../comune/supabase'
import { useDiretta } from '../../comune/diretta'
import { useEffect, useState } from 'react'
import { usePersone } from '../../comune/persone'
import { TABELLE, comeAndata, useMissioni } from './motore'
import './missioni.css'

const PER_PAGINA = 6

/** Recap e gran finale: prima la situazione di ognuno, poi le missioni svelate, a pagine che girano da sole. */
export default function Tv() {
  const g = useMissioni()
  const { persone, nome } = usePersone()
  // Solo chi e a che punto: i testi delle missioni in corso non arrivano nemmeno qui.
  const [segrete] = useDiretta(TABELLE, async () => (await supabase.rpc('missioni_elenco')).data as { profilo_id: string; stato: string }[] | null, 5_000)
  const [pagina, setPagina] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setPagina((p) => p + 1), 12_000)
    return () => clearInterval(t)
  }, [])
  if (!g) return <p className="ciano">Attendere, prego...</p>
  // La TV è collegata col profilo di chi tiene la regia: le sue missioni segrete qui non devono comparire.
  const svelate = g.missioni.filter((m) => m.svelata_il && m.stato !== 'cambiata')
  const pagine = 1 + Math.ceil(svelate.length / PER_PAGINA)
  const p = pagina % pagine
  return (
    <section className="mi-tv">
      <h2 className="fascia"><span>MISSIONI SEGRETE</span><span>{pagine > 1 ? `${p + 1}/${pagine}` : ''}</span></h2>
      {p === 0 && (
        <table>
          <thead><tr><th></th><th>Riuscite</th><th>Bruciate</th><th>Sgamate</th><th>Adesso</th></tr></thead>
          <tbody>
            {persone.map((x) => {
              const sue = svelate.filter((m) => m.profilo_id === x.id)
              return (
                <tr key={x.id}><td className="giallo">{x.nome}</td><td>{sue.filter((m) => m.stato === 'riuscita' && m.valida).length}</td><td>{sue.filter((m) => m.stato === 'bruciata').length}</td>
                  <td>{g.accuse.filter((a) => a.da === x.id && a.stato === 'giusta').length}</td><td>{segrete?.some((m) => m.profilo_id === x.id && ['in_corso', 'da_confermare'].includes(m.stato)) ? 'in missione' : ''}</td></tr>
              )
            })}
          </tbody>
        </table>
      )}
      <ul>
        {p > 0 && svelate.slice((p - 1) * PER_PAGINA, p * PER_PAGINA).map((m) => (
          <li key={m.id}><p><span className="giallo">{nome(m.profilo_id)}</span> · {m.titolo} · <span className={m.stato === 'riuscita' && m.valida ? 'verde' : 'rosso'}>{comeAndata(m)}</span></p><p className="mi-piccolo">{m.testo}</p></li>
        ))}
      </ul>
    </section>
  )
}
