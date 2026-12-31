import { supabase } from '../comune/supabase'
import { useDiretta } from '../comune/diretta'
import { adesso, useAdesso } from '../comune/orologio'
import { usePersone } from '../comune/persone'
import { useSerata } from '../comune/serata'
import { trovaModulo } from '../moduli/elenco'
import { Attendi, Gruppo, Luce } from './Pezzi'
import { ApriMedico, Medico, useMedicoAperto } from './Medico'

type Presenza = { profilo_id: string; visto_il: string; modulo: string | null; rete_ms: number | null }
const VIVO_MS = 50_000

/** Cosa funziona e cosa no, adesso: TV, Spotify, database e ogni telefono. */
export function useSalute() {
  const ora = useAdesso(2_000)
  const { serata } = useSerata()
  const { persone } = usePersone()
  const [dati] = useDiretta([], async () => {
    const inizio = performance.now()
    const [tv, musica, presenze, squizz] = await Promise.all([
      supabase.from('tv_stato').select('modulo, visto_il').eq('id', 1).maybeSingle(),
      supabase.from('musica_tv').select('problema, visto_il').eq('id', 1).maybeSingle(),
      supabase.from('presenze').select('profilo_id, visto_il, modulo, rete_ms'),
      supabase.from('squizz_stato').select('brani_pronti').eq('id', 1).maybeSingle(),
    ])
    if (!tv.data || !musica.data || !presenze.data || !squizz.data) return null
    return { tv: tv.data, musica: musica.data, presenze: presenze.data as Presenza[], brani: squizz.data.brani_pronti as boolean, rete_ms: Math.round(performance.now() - inizio), letto: adesso() }
  }, 10_000, { fisso: true })
  if (!dati || !serata) return null
  const da = (d: string | null | undefined) => (d ? Math.max(0, Math.round((ora - Date.parse(d)) / 1000)) : null)
  const tvDa = da(dati.tv.visto_il)
  const tvOk = tvDa !== null && tvDa < 25
  const telefoni = persone.map((p) => {
    const x = dati.presenze.find((y) => y.profilo_id === p.id)
    return { ...p, da: da(x?.visto_il), ok: !!x && ora - Date.parse(x.visto_il) < VIVO_MS, modulo: x?.modulo ?? null, rete_ms: x?.rete_ms ?? null }
  })
  const voci = [
    { nome: 'Database', ok: ora - dati.letto < 25_000, dice: `risponde in ${dati.rete_ms} ms` },
    { nome: 'TV', ok: tvOk, dice: tvOk ? `mostra ${dati.tv.modulo === 'finale' ? 'l\'ultimo minuto' : trovaModulo(dati.tv.modulo).nome}` : 'non collegata: apri la pagina TV sul Mac' },
    { nome: 'Spotify', ok: da(dati.musica.visto_il) !== null && da(dati.musica.visto_il)! < 25 && !dati.musica.problema, dice: dati.musica.problema ?? 'collegato alla TV' },
    { nome: 'Brani dello Squizz', ok: dati.brani, dice: dati.brani ? 'pronti sulla TV' : 'la TV non li ha: escono solo domande scritte' },
  ]
  return { voci, telefoni, problemi: voci.slice(0, 2).filter((v) => !v.ok).length }
}

const quanto = (s: number | null) => (s === null ? 'mai visto' : s < 60 ? `visto ${s} s fa` : s < 3600 ? `visto ${Math.round(s / 60)} min fa` : `visto ${Math.round(s / 3600)} h fa`)

export function Salute({ salute }: { salute: ReturnType<typeof useSalute> }) {
  const [medico, setMedico] = useMedicoAperto()
  if (medico) return <Medico chiudi={() => setMedico(false)} />
  if (!salute) return <Attendi />
  const accesi = salute.telefoni.filter((t) => t.ok).length
  return (
    <>
      <Gruppo titolo="La baracca" spiega="Se la TV si blocca, ricarica la pagina sul Mac: riprende da dov'era.">
        <ul className="regia-lista">
          {salute.voci.map((v) => <li key={v.nome}><Luce di={v.ok ? 'verde' : 'rosso'} /><span className="cresce"><b>{v.nome}</b>: {v.dice}</span></li>)}
        </ul>
        <ApriMedico apri={() => setMedico(true)} />
      </Gruppo>
      <Gruppo titolo={`Telefoni: ${accesi} su ${salute.telefoni.length}`} spiega="Un telefono con lo schermo spento risulta scollegato: riprende da solo appena si riaccende.">
        <ul className="regia-lista stretta">
          {salute.telefoni.map((t) => {
            const lenta = t.ok && t.rete_ms !== null && t.rete_ms > 1500
            return (
              <li key={t.id}><Luce di={!t.ok ? 'spenta' : lenta ? 'giallo' : 'verde'} /><span className="cresce"><b>{t.nome}</b>: {quanto(t.da)}{t.ok && t.modulo && `, vede ${trovaModulo(t.modulo).nome}`}</span>
                {lenta && <span className="male">rete lenta</span>}</li>
            )
          })}
        </ul>
      </Gruppo>
    </>
  )
}
