import { useState } from 'react'
import { chiama } from '../comune/diretta'
import { rileggiDiagnosi, useDiagnosi } from '../comune/diagnosi'
import { useSessione } from '../comune/sessione'
import { Icona } from '../comune/win98/Win98'

/** Nel menu Start: chi vede arrivare tardi le domande accende il registro fine sul suo telefono, o lo spegne. Se l'ha acceso la regia per tutti lo dice e basta. */
export function VoceRitardi() {
  const { profilo } = useSessione()
  const stato = useDiagnosi()
  const [occupato, setOccupato] = useState(false)
  if (!stato || !profilo) return null
  const mio = stato.persone.includes(profilo.id)
  const tocca = async () => {
    setOccupato(true)
    await chiama('diagnosi_io', { si: !mio })
    rileggiDiagnosi()
    setOccupato(false)
  }
  return (
    <button role="menuitemcheckbox" aria-checked={mio || stato.acceso} disabled={occupato || stato.acceso} onClick={tocca}>
      <Icona nome="cuore" /><span>Domande in ritardo?<br /><small>{stato.acceso ? 'Il medico sta già guardando' : mio ? 'Il medico guarda questo telefono. Tocca per smettere' : 'Tocca: il medico guarda questo telefono'}</small></span>
    </button>
  )
}
