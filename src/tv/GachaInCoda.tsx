import { useState } from 'react'
import { supabase } from '../comune/supabase'
import { useDiretta } from '../comune/diretta'
import { adesso, useAdesso } from '../comune/orologio'
import { usePersone } from '../comune/persone'
import { Cromo, Riquadro } from '../comune/ps1/Ps1'
import { SchermoPs1 } from '../comune/ps1/SchermoPs1'
import { useGadget } from '../moduli/gadget/motore'
import { Palla } from '../moduli/gadget/Palla'
import './gacha-in-coda.css'

/** Dopo la consegna si ricorda per un po' a chi tocca aprire, poi basta: magari sta in bagno. */
const TOCCA_MS = 90_000

/**
 * In basso a destra: chi ha vinto un gacha che la regia deve ancora consegnare, poi chi deve aprirlo.
 * Mai sopra una domanda o un lotto aperto: lo Squizz lo fa vedere quando si ferma, cioè quando maturano i suoi premi.
 */
export function GachaInCoda({ modulo }: { modulo: string }) {
  const g = useGadget()
  const { nome } = usePersone()
  const [occupata] = useDiretta(['squizz_stato', 'asta_lotti', 'icone_scontri'], async () => {
    if (modulo === 'squizz') return { si: !!(await supabase.from('squizz_stato').select('attivo').eq('id', 1).maybeSingle()).data?.attivo }
    if (modulo === 'asta') return { si: !!(await supabase.from('asta_lotti').select('id').eq('stato', 'aperto').limit(1)).data?.length }
    return { si: modulo === 'icone' || modulo === 'anni' }
  }, 3_000)
  if (!g || !occupata || occupata.si) return null
  const daAprire = g.palline.filter((p) => !p.aperta_il && p.gioco !== 'antinatale' && adesso() - Date.parse(p.consegnata_il ?? '') < TOCCA_MS).at(-1)
  const primo = daAprire ?? g.coda[0]
  if (!primo) return null
  return <Avviso key={`${primo.id}${!!daAprire}`} nome={nome(primo.profilo_id)} consegnato={!!daAprire} quanti={g.coda.length} />
}

/** Grande per dodici secondi ogni minuto, poi una targhetta: ricorda senza coprire la classifica. */
function Avviso({ nome, consegnato, quanti }: { nome: string; consegnato: boolean; quanti: number }) {
  const ora = useAdesso(500)
  const [nato] = useState(adesso)
  const grande = (ora - nato) % 60_000 < 12_000
  return (
    <SchermoPs1 sopra className="coda-tv">
      <aside className={`coda-gacha ${grande ? 'grande' : ''}`} key={String(grande)} role="status">
        <Palla trema={grande} />
        <Riquadro>
          <p>{consegnato ? 'Tocca a' : 'Gacha vinto da'}</p>
          <Cromo className="giallo">{nome}</Cromo>
          {grande && <p>{consegnato ? 'Apri il gacha dal telefono' : quanti > 1 ? `Regia, ne hai ${quanti} da consegnare` : 'Regia, consegnalo!'}</p>}
        </Riquadro>
      </aside>
    </SchermoPs1>
  )
}
