import { useState } from 'react'
import { chiama } from '../../comune/diretta'
import { usePersone } from '../../comune/persone'
import { useSerata } from '../../comune/serata'
import { Conferma } from '../../regia/Conferma'
import { Attendi, Errore, Gruppo } from '../../regia/Pezzi'
import { racconta, useRota } from './motore'

const FASI = { vuota: 'nessuno di turno', tocca: 'aspetta la leva', gira: 'sta girando', esito: 'esito in TV' }

export default function Regia() {
  const r = useRota()
  const { persone, nome } = usePersone()
  const { serata } = useSerata()
  const [errore, setErrore] = useState<string | null>(null)
  if (!r || !serata) return <Attendi />
  const { turno, giro, fase, stato } = r
  const comanda = async (azione: string, valori: Record<string, unknown> = {}) => {
    setErrore(await chiama('rota_regia', { azione, valori }))
    r.ricarica()
  }
  const com = giro && fase !== 'gira' ? racconta(r, nome) : null
  return (
    <>
      <Errore testo={errore} />
      <Gruppo titolo="Tocca a" spiega="Chi è di turno tira la leva dal suo telefono, finché non vince un gacha o decide di lasciare. Annullando il giro tornano indietro lire, punti e gacha.">
        <p className="regia-turno"><b>{turno && (turno.aperto || giro) ? nome(turno.profilo_id) : 'Nessuno'}</b><span>{turno?.aperto || giro ? FASI[fase] : 'Scegli chi gira'}</span></p>
        {com && <p className="regia-brano w98-incavo">{com.titolo.replace(/!$/, '')}{com.testo && `: ${com.testo}`}</p>}
        <div className="regia-due">
          {!!serata.anno && serata.anno > 1989 && !turno?.aperto && <button className="w98-principale" onClick={() => comanda('turno', { anno: serata.anno })}>Gira l'ultimo del {serata.anno}</button>}
          {r.puoGirare && <button className="w98-principale" onClick={() => comanda('gira')}>Tira la leva al posto suo</button>}
          {turno?.aperto && <button onClick={() => comanda('chiudi')}>Chiudi il turno</button>}
          {com && giro!.testo && <button onClick={() => comanda('altra_penitenza', { giro: giro!.id })}>Altra penitenza</button>}
        </div>
        {com && <Conferma className="pericolo" testo="Annulla il giro" domanda="Tolgo punti e premio di questo giro?" fai={() => comanda('annulla', { giro: giro!.id })} />}
      </Gruppo>
      <Gruppo titolo="Chi gira" spiega={`Tocca un nome per dargli la Ruota. ${stato.senza_limite ? 'Adesso senza limite di gacha' : `Al massimo ${stato.max_premi} gacha`} a testa: chi li ha già gira lo stesso, per punti e lire.`}>
        <div className="regia-persone">
          {persone.map((p) => <button key={p.id} aria-pressed={!!turno?.aperto && turno.profilo_id === p.id} onClick={() => comanda('turno', { anno: serata.anno, profilo_id: p.id })}>{p.nome}</button>)}
        </div>
        <label className="spunta">
          <input type="checkbox" checked={stato.libera} onChange={(e) => comanda('libera', { attiva: e.target.checked })} />
          Ruota libera: gira chi vuole, coi gacha in palio
        </label>
        <label className="spunta">
          <input type="checkbox" checked={stato.senza_limite} onChange={(e) => comanda('senza_limite', { attiva: e.target.checked })} />
          Gacha senza limite a testa
        </label>
      </Gruppo>
    </>
  )
}
