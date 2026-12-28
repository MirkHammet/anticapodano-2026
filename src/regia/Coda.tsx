import { useState } from 'react'
import { chiama } from '../comune/diretta'
import { usePersone } from '../comune/persone'
import { Icona } from '../comune/win98/Win98'
import { useGadget, type Pallina } from '../moduli/gadget/motore'

/** Gacha già vinti che aspettano il via della regia, dal più vecchio. */
export const useCoda = (): Pallina[] => useGadget()?.coda ?? []

export const consegna = (ids: number[]) => chiama('gacha_regia', { azione: 'consegna', valori: { ids } })

/** Striscia sopra la barra, in ogni scheda, finché c'è un gacha da consegnare. "Dopo" la chiude fino alla prossima vincita. */
export function DaConsegnare({ coda, apri }: { coda: Pallina[]; apri?: () => void }) {
  const { nome } = usePersone()
  const [visti, setVisti] = useState<number[]>([])
  const [occupato, setOccupato] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const nuovi = coda.filter((p) => !visti.includes(p.id))
  const primo = nuovi[0]
  if (!primo) return null
  return (
    <aside className="regia-coda" role="status">
      <Icona nome="regalo" />
      <p><b>Gacha da consegnare a {nome(primo.profilo_id)}</b><span>{errore ?? `${coda.length > 1 ? `In coda ${coda.length}. ` : ''}${primo.motivo}`}</span></p>
      <button className="w98-principale" disabled={occupato} onClick={async () => {
        setOccupato(true)
        const e = await consegna([primo.id])
        setErrore(e)
        if (!e) setVisti([...visti, primo.id])
        setOccupato(false)
      }}>Consegna</button>
      {apri && <button onClick={apri}>Vedi la coda</button>}
      <button onClick={() => setVisti([...visti, ...nuovi.map((p) => p.id)])}>Dopo</button>
    </aside>
  )
}
