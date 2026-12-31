import { useSessione } from '../comune/sessione'
import { Bandierina, Icona } from '../comune/win98/Win98'
import { VoceInstalla } from '../comune/Installa'
import { VoceRitardi } from './Ritardi'
import type { Conto } from './Conto'

export type Pagina = 'ora' | 'casa' | 'tombola' | 'missioni' | 'gadget' | 'classifica' | 'faccia' | 'vince' | 'lire' | 'regia'
type Voce = { pagina: Pagina; nome: string; icona: string; novita?: number }

/** Le pagine che si aprono dalla casa e dal menu Start. */
export function useVoci(missioni: number, gacha: number, tombola: number): Voce[] {
  const { profilo } = useSessione()
  return [
    { pagina: 'tombola', nome: 'La mia tombola', icona: 'tombola', novita: tombola },
    { pagina: 'missioni', nome: 'La mia missione', icona: 'busta', novita: missioni },
    { pagina: 'gadget', nome: 'I miei gacha', icona: 'pallina', novita: gacha },
    { pagina: 'classifica', nome: 'Classifica', icona: 'coppa' },
    { pagina: 'vince', nome: 'Come si vince', icona: 'info' },
    { pagina: 'faccia', nome: 'La mia faccia', icona: 'persona' },
    ...(profilo?.ruolo === 'staff' ? [{ pagina: 'regia', nome: 'Regia', icona: 'megafono' } as Voce] : []),
  ]
}

type Barra = { pagina: Pagina; adesso: { nome: string; icona: string } | null; aperto: boolean; setAperto: (v: boolean) => void; vai: (p: Pagina) => void; voci: Voce[]; conto: Conto }

/** Barra in fondo al telefono: Start, il gioco in onda, punti e lire sempre in vista. */
export function Barra({ pagina, adesso, aperto, setAperto, vai, voci, conto }: Barra) {
  const { profilo, esci } = useSessione()
  const novita = voci.some((v) => v.novita)
  return (
    <>
      {aperto && (
        <>
          <div className="start-dietro" onClick={() => setAperto(false)} />
          <div className="start" role="menu" aria-label="Menu Start">
            <p className="start-fianco" aria-hidden>AC98</p>
            <div>
              <button role="menuitem" className="start-conto" aria-current={pagina === 'lire' || undefined} onClick={() => vai('lire')}><span><b>{conto.punti ?? '...'} punti{conto.posto && `, ${conto.posto}°`}</b><br /><b className="lire">{conto.lire ?? '...'} lire</b></span></button>
              {voci.map((v) => (
                <button key={v.pagina} role="menuitem" aria-current={pagina === v.pagina || undefined} onClick={() => vai(v.pagina)}>
                  <Icona nome={v.icona} /><span>{v.nome}</span>{!!v.novita && <em className="novita">{v.novita}</em>}
                </button>
              ))}
              <hr />
              {adesso && <button role="menuitem" onClick={() => vai('ora')}><Icona nome={adesso.icona} /><span>{adesso.nome}</span></button>}
              <button role="menuitem" onClick={() => vai('casa')}><Icona nome="computer" /><span>Desktop</span></button>
              <VoceRitardi />
              <VoceInstalla />
              <button role="menuitem" onClick={esci}><Icona nome="lucchetto" /><span>Esci, non sono {profilo?.nome}</span></button>
            </div>
          </div>
        </>
      )}
      <nav className="w98-barra">
        <button className="w98-start" aria-expanded={aperto} onClick={() => setAperto(!aperto)}><Bandierina />Start{novita && !aperto && <em className="novita" aria-label="novità">!</em>}</button>
        {adesso ? <button className={`w98-attivita ${pagina === 'ora' ? 'attiva' : ''}`} aria-pressed={pagina === 'ora'} onClick={() => vai('ora')}><Icona nome={adesso.icona} /><span>{adesso.nome}</span></button>
          : <button className={`w98-attivita ${pagina === 'casa' ? 'attiva' : ''}`} aria-pressed={pagina === 'casa'} onClick={() => vai('casa')}><Icona nome="computer" /><span>Desktop</span></button>}
        <p className="w98-vassoio conto"><span><b>{conto.punti ?? '...'}</b> punti</span><span className="lire"><b>{conto.lire ?? '...'}</b> £</span></p>
      </nav>
    </>
  )
}
