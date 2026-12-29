import { useSerata } from '../../comune/serata'
import { Attendi, Errore, Gruppo } from '../../regia/Pezzi'
import { useComandoTutorial, useTutorial } from './motore'
import { PAGINE } from './testi'

export default function Regia() {
  const { serata } = useSerata()
  const pagina = useTutorial()
  const { fai, errore, invio } = useComandoTutorial()
  if (!serata || !pagina) return <Attendi />
  const inOnda = serata.modulo === 'tutorial'
  const { titolo, righe } = PAGINE[pagina - 1]
  return (
    <>
      <Errore testo={errore} />
      <Gruppo titolo={inOnda ? `In TV: ${pagina} di ${PAGINE.length}` : 'Non in onda'} spiega="Spiega l'app a chi non l'ha mai vista. Le pagine non girano da sole: le mandi avanti tu, parlando.">
        <div className="tu-pagina w98-incavo"><b>{titolo}</b>{righe.map((x) => <p key={x}>{x}</p>)}</div>
        {inOnda && <div className="regia-due">
          <button disabled={invio || pagina === 1} onClick={() => fai('pagina', { a: pagina - 1, da: pagina })}>Indietro</button>
          <button className="w98-principale" disabled={invio || pagina === PAGINE.length} onClick={() => fai('pagina', { a: pagina + 1, da: pagina })}>Avanti</button>
        </div>}
        {!inOnda && <button className="w98-principale" disabled={invio} onClick={() => fai('apri')}>Apri in TV dalla prima</button>}
      </Gruppo>
      <Gruppo titolo="Vai a una pagina" spiega="Per tornare su una cosa sola, se qualcuno chiede.">
        <div className="tu-elenco">
          {PAGINE.map((p, i) => <button key={p.titolo} aria-pressed={i + 1 === pagina} disabled={invio} onClick={() => fai('pagina', { a: i + 1 })}>{p.titolo}</button>)}
        </div>
      </Gruppo>
    </>
  )
}
