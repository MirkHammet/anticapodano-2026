import { useSerata } from '../comune/serata'
import { useSessione } from '../comune/sessione'
import { useFacce } from '../comune/facce'
import { mancano } from '../comune/orologio'
import { Finestra, Icona, Led } from '../comune/win98/Win98'
import { StrisciaInstalla } from '../comune/Installa'
import type { Pagina, useVoci } from './Barra'
import type { Conto } from './Conto'

type Casa = { ora: number; vai: (p: Pagina) => void; voci: ReturnType<typeof useVoci>; adesso: { nome: string; icona: string } | null; conto: Conto }

/** La scrivania: punti e lire in alto, icone grandi, e in basso cosa succede adesso. */
export function Casa({ ora, vai, voci, adesso, conto }: Casa) {
  const { serata } = useSerata()
  const { profilo } = useSessione()
  const facce = useFacce(profilo?.id)
  if (!serata || !profilo) return null
  const m = mancano(serata.mezzanotte, ora)
  const senzaFaccia = facce && !facce[profilo.id]
  return (
    <div className="casa">
      <StrisciaInstalla />
      <Finestra titolo={`Desktop di ${profilo.nome}`} icona="computer" avviso chiudi={false}>
        <div className="casa-conto">
          <p className="w98-incavo">Punti<b>{conto.punti ?? '...'}</b></p>
          <button type="button" className="lire" aria-label={`Lire: ${conto.lire ?? '...'}. Vedi da dove arrivano`} onClick={() => vai('lire')}>Lire: vedi<b>{conto.lire ?? '...'}</b></button>
        </div>
        <div className="casa-riga">
          <span>{conto.posto ? `Sei ${conto.posto}° su ${conto.quanti}` : `Ciao ${profilo.nome}`}</span>
          <span>{m.totale_s === 0 ? 'È già il futuro' : <>{m.giorni ? <>{m.giorni === 1 ? '1 giorno' : `${m.giorni} giorni`} e </> : 'Mancano '}<Led testo={`${String(m.ore).padStart(2, '0')}-${String(m.minuti).padStart(2, '0')}`} alto={34} nome="Alla mezzanotte" /></>}</span>
        </div>
      </Finestra>
      <div className="casa-icone">
        {voci.map((v) => (
          <button key={v.pagina} className="w98-piatto" onClick={() => vai(v.pagina)}>
            <span className="casa-disegno"><Icona nome={v.icona} lato={64} />{!!v.novita && <em className="novita">{v.novita}</em>}</span><span>{v.nome}</span>
          </button>
        ))}
      </div>
      {senzaFaccia
        ? <button className="casa-fumetto" onClick={() => vai('faccia')}><Icona nome="attenzione" lato={48} /><span><b>Manca la tua faccia</b>Metti la tua faccia più brutta</span></button>
        : adesso ? <button className="casa-fumetto" onClick={() => vai('ora')}><Icona nome={adesso.icona} lato={48} /><span><b>Adesso: {adesso.nome}</b>Tocca qui per entrare</span></button>
          : <p className="casa-fumetto"><Icona nome="info" lato={48} /><span><b>Per ora si beve</b>Quando parte un gioco, si apre qui da solo.</span></p>}
    </div>
  )
}
