import { supabase } from '../../comune/supabase'
import { useDiretta } from '../../comune/diretta'
import { useEffect, useState } from 'react'
import { Palco } from '../../comune/Palco'
import { usePersone } from '../../comune/persone'
import { Frequenza, Radio, Ritratto } from '../../comune/radio/Radio'
import { useSerata } from '../../comune/serata'
import { TABELLE, comeAndata, useMissioni, type Missione } from './motore'
import './missioni.css'

const PER_PAGINA = 3

/** Recap e gran finale: prima la situazione di ognuno, poi le missioni svelate, a pagine che girano da sole. */
export default function Tv() {
  const g = useMissioni()
  const { serata } = useSerata()
  const { persone, nome } = usePersone()
  // Solo chi e a che punto: i testi delle missioni in corso non arrivano nemmeno qui.
  const [segrete] = useDiretta(TABELLE, async () => (await supabase.rpc('missioni_elenco')).data as { profilo_id: string; stato: string }[] | null, 5_000)
  const [pagina, setPagina] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setPagina((p) => p + 1), 12_000)
    return () => clearInterval(t)
  }, [])
  // La TV è collegata col profilo di chi tiene la regia: le sue missioni segrete qui non devono comparire.
  const svelate = g?.missioni.filter((m) => m.svelata_il && m.stato !== 'cambiata') ?? []
  const pagine = 1 + Math.ceil(svelate.length / PER_PAGINA)
  const p = pagina % pagine
  const inMissione = (id: string) => segrete?.some((m) => m.profilo_id === id && ['in_corso', 'da_confermare'].includes(m.stato))
  // Nel gran finale è tutto svelato: niente colonna "Adesso" e niente segreti da promettere.
  const finito = !!g && !g.stato.attive && !!segrete?.length && !segrete.some((m) => ['in_corso', 'da_confermare'].includes(m.stato))
  return (
    <Palco>
      <Radio tv>
        {serata?.prova && <p className="in-prova">MODALITÀ TEST</p>}
        <header className="mi-tv-testa"><h2>{p === 0 ? 'Missioni segrete' : 'Missioni svelate'}</h2><Frequenza testo={`500.${String(p).padStart(2, '0')}`} alto={62} /></header>
        {!g ? <p>Attendere, prego...</p> : p === 0 ? (
          <div className={`mi-recap radio-riquadro ${finito ? 'finito' : ''}`} role="table">
            <div role="row"><span>Agente</span><span>Riuscite</span><span>Bruciate</span><span>Sgamate</span>{!finito && <span>Adesso</span>}</div>
            {persone.map((x) => {
              const sue = svelate.filter((m) => m.profilo_id === x.id)
              const numeri = [sue.filter((m) => m.stato === 'riuscita' && m.valida).length, sue.filter((m) => m.stato === 'bruciata').length, g.accuse.filter((a) => a.da === x.id && a.stato === 'giusta').length]
              return <div role="row" key={x.id}><b>{x.nome}</b>{numeri.map((n, i) => <b key={i} className={n ? ['oro', 'male', 'verde'][i] : 'zero'}>{n}</b>)}{!finito && <b>{inMissione(x.id) ? 'in missione' : ''}</b>}</div>
            })}
          </div>
        ) : (
          <div className="mi-tre">
            {svelate.slice((p - 1) * PER_PAGINA, p * PER_PAGINA).map((m) => (
              <div key={m.id} className="radio-riquadro"><Ritratto chi={m.profilo_id} nome={nome(m.profilo_id)} /><div><p className="mi-nota">{nome(m.profilo_id)} doveva:</p><p className="mi-forte">{m.testo}</p></div><Esito m={m} punti={g.stato.punti_riuscita} /></div>
            ))}
          </div>
        )}
        <footer className="mi-tv-piede"><span>{p === 0 ? (finito ? 'Missioni finite: adesso si svela tutto' : 'I testi delle missioni in corso restano segreti') : 'Si contesta dal telefono'}</span><span>{pagine > 1 && `${p + 1} di ${pagine}`}</span></footer>
      </Radio>
    </Palco>
  )
}

/** Timbro con l'esito, storto come quelli veri. */
export function Esito({ m, punti }: { m: Missione; punti: number }) {
  const bene = m.stato === 'riuscita' && m.valida
  return <div className={`mi-esito-tv ${bene ? '' : 'male'}`}><b>{bene ? 'Compiuta' : comeAndata(m)}</b>{bene && <span>+{punti} punti</span>}</div>
}
