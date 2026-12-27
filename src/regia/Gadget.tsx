import { useState } from 'react'
import { supabase } from '../comune/supabase'
import { useDiretta } from '../comune/diretta'
import { usePersone } from '../comune/persone'
import type { Gadget as Premio } from '../moduli/rota/motore'

const DOVE = { rota: 'Sacra Rota', asta: 'Asta', podio: 'Podio' }

/** I 18 gadget: dove si vincono e chi li ha. Si corregge tutto a mano. */
export function Gadget() {
  const { persone } = usePersone()
  const [errore, setErrore] = useState(false)
  const [gadget, ricarica] = useDiretta(['gadget'], async () => {
    const { data } = await supabase.from('gadget').select('*').order('id')
    return data as Premio[] | null
  }, 10_000)
  if (!gadget?.length) return null
  const cambia = async (id: number, cambi: Record<string, unknown>) => {
    const { data, error } = await supabase.from('gadget').update(cambi).eq('id', id).select('id')
    setErrore(!!error || !data?.length)
    ricarica()
  }
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>GADGET</span><span>{gadget.filter((g) => !g.vinto_da).length} da vincere</span></h2>
      {errore && <p className="errore" role="alert">Non salvato. Riprova.</p>}
      <ul className="movimenti gadget-elenco">
        {gadget.map((g) => (
          <li key={g.id}>
            <span>{g.etichetta}</span>
            <select value={g.destinazione} disabled={!!g.vinto_da} aria-label={`Dove si vince: ${g.etichetta}`} onChange={(e) => cambia(g.id, { destinazione: e.target.value })}>
              {Object.entries(DOVE).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
            </select>
            <select value={g.vinto_da ?? ''} aria-label={`Chi ha vinto: ${g.etichetta}`}
              onChange={(e) => cambia(g.id, e.target.value ? { vinto_da: e.target.value, vinto_con: g.destinazione === 'podio' ? 'podio' : 'regia', vinto_il: new Date().toISOString() } : { vinto_da: null, vinto_con: null, vinto_il: null })}>
              <option value="">Di nessuno</option>
              {persone.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </li>
        ))}
      </ul>
    </section>
  )
}
