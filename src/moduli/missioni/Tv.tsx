import { useEffect, useState } from 'react'
import { usePersone } from '../../comune/persone'
import { comeAndata, useMissioni } from './motore'
import './missioni.css'

const PER_PAGINA = 6

/** Riepilogo: tutte le missioni svelate, a pagine che girano da sole. */
export default function Tv() {
  const g = useMissioni()
  const { nome } = usePersone()
  const [pagina, setPagina] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setPagina((p) => p + 1), 12_000)
    return () => clearInterval(t)
  }, [])
  if (!g) return <p className="ciano">Attendere, prego...</p>
  // La TV è collegata col profilo di chi tiene la regia: le sue missioni segrete qui non devono comparire.
  const svelate = g.missioni.filter((m) => m.svelata_il && m.stato !== 'cambiata')
  const pagine = Math.max(1, Math.ceil(svelate.length / PER_PAGINA))
  const p = pagina % pagine
  return (
    <section className="mi-tv">
      <h2 className="fascia"><span>MISSIONI SEGRETE</span><span>{pagine > 1 ? `${p + 1}/${pagine}` : ''}</span></h2>
      {!svelate.length && <p>Nessuna missione svelata, per ora. Fidatevi pure di chi avete accanto.</p>}
      <ul>
        {svelate.slice(p * PER_PAGINA, (p + 1) * PER_PAGINA).map((m) => (
          <li key={m.id}><p><span className="giallo">{nome(m.profilo_id)}</span> · {m.titolo} · <span className={m.stato === 'riuscita' && m.valida ? 'verde' : 'rosso'}>{comeAndata(m)}</span></p><p className="mi-piccolo">{m.testo}</p></li>
        ))}
      </ul>
    </section>
  )
}
