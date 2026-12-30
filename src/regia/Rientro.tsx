import { useState, type ReactNode } from 'react'
import qrcode from 'qrcode-generator'
import { usePersone } from '../comune/persone'
import { linkPerRientrare } from '../comune/sessione'
import { Errore, Gruppo } from './Pezzi'

/** Il link personale per chi ha cambiato telefono o ha perso i dati: ridà il suo profilo, con punti, gacha e missioni. Finché il codice è in vista prende il posto di `children`. */
export function Rientro({ children }: { children: ReactNode }) {
  const { persone, nome } = usePersone()
  const [link, setLink] = useState<{ chi: string; url: string } | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [copiato, setCopiato] = useState(false)
  const fai = async (chi: string) => {
    setLink(null); setErrore(null); setCopiato(false)
    if (!chi) return
    const url = await linkPerRientrare(chi)
    if (url) setLink({ chi, url }); else setErrore('Link non creato. Riprova.')
  }
  return (
    <><Gruppo titolo="Ha cambiato telefono?" spiega="Scegli chi è e fagli inquadrare il codice col telefono nuovo. Vale un'ora, una volta sola.">
      <Errore testo={errore} />
      <select value={link?.chi ?? ''} aria-label="Chi deve rientrare" onChange={(e) => fai(e.target.value)}>
        <option value="">Scegli chi deve rientrare</option>
        {persone.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
      {link && (
        <div className="regia-rientro">
          <Quadro testo={link.url} nome={`Codice per ${nome(link.chi)}`} />
          <p>Solo per <b>{nome(link.chi)}</b></p>
          <div className="regia-due">
            <button onClick={() => navigator.clipboard.writeText(link.url).then(() => setCopiato(true), () => setErrore('Non riesco a copiarlo: usa il codice.'))}>{copiato ? 'Copiato' : 'Copia il link'}</button>
            <button onClick={() => fai('')}>Nascondi</button>
          </div>
        </div>
      )}
    </Gruppo>{!link && children}</>
  )
}

function Quadro({ testo, nome }: { testo: string; nome: string }) {
  const q = qrcode(0, 'L')
  q.addData(testo)
  q.make()
  const n = q.getModuleCount()
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
  return <svg viewBox={`0 0 ${n + 8} ${n + 8}`} shapeRendering="crispEdges" role="img" aria-label={nome}><path fill="#fff" d={`M0 0h${n + 8}v${n + 8}H0z`} /><path d={d} /></svg>
}
