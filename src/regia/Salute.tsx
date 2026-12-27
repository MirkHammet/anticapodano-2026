import { supabase } from '../comune/supabase'
import { useDiretta } from '../comune/diretta'
import { adesso, useAdesso } from '../comune/orologio'
import { usePersone } from '../comune/persone'
import { useSerata } from '../comune/serata'
import { trovaModulo } from '../moduli/elenco'

type Presenza = { profilo_id: string; visto_il: string; modulo: string | null; rete_ms: number | null }
const VIVO_MS = 50_000

/** Cosa funziona e cosa no, adesso: TV, Spotify, database e ogni telefono. */
export function useSalute() {
  const ora = useAdesso(2_000)
  const { serata } = useSerata()
  const { persone } = usePersone()
  const [dati] = useDiretta(['tv_stato', 'musica_tv'], async () => {
    const inizio = performance.now()
    const [tv, musica, presenze, squizz] = await Promise.all([
      supabase.from('tv_stato').select('modulo, visto_il').eq('id', 1).maybeSingle(),
      supabase.from('musica_tv').select('problema, visto_il').eq('id', 1).maybeSingle(),
      supabase.from('presenze').select('profilo_id, visto_il, modulo, rete_ms'),
      supabase.from('squizz_stato').select('brani_pronti').eq('id', 1).maybeSingle(),
    ])
    if (!tv.data || !musica.data || !presenze.data || !squizz.data) return null
    return { tv: tv.data, musica: musica.data, presenze: presenze.data as Presenza[], brani: squizz.data.brani_pronti as boolean, rete_ms: Math.round(performance.now() - inizio), letto: adesso() }
  }, 8_000)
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
    { nome: 'Brani dello Squizz', ok: dati.brani, dice: dati.brani ? 'cartella pronta sul Mac' : 'cartella non scelta: partono domande di riserva' },
  ]
  return { voci, telefoni, problemi: voci.slice(0, 2).filter((v) => !v.ok).length }
}

const quanto = (s: number | null) => (s === null ? 'mai visto' : s < 60 ? `visto ${s} s fa` : s < 3600 ? `visto ${Math.round(s / 60)} min fa` : `visto ${Math.round(s / 3600)} h fa`)

export function Salute({ salute }: { salute: ReturnType<typeof useSalute> }) {
  if (!salute) return <p>Attendere, prego...</p>
  const accesi = salute.telefoni.filter((t) => t.ok).length
  return (
    <section className="riquadro">
      <h2 className="fascia"><span>SALUTE</span><span>{accesi} telefoni su {salute.telefoni.length}</span></h2>
      <ul className="movimenti">
        {salute.voci.map((v) => <li key={v.nome}><span><b className={v.ok ? 'verde' : 'rosso'}>{v.ok ? 'OK' : 'NO'}</b> {v.nome}: {v.dice}</span></li>)}
      </ul>
      <ul className="movimenti">
        {salute.telefoni.map((t) => (
          <li key={t.id}><span><b className={t.ok ? 'verde' : 'rosso'}>{t.ok ? 'OK' : '--'}</b> {t.nome}: {quanto(t.da)}{t.ok && t.modulo && `, vede ${trovaModulo(t.modulo).nome}`}</span>
            {t.ok && t.rete_ms !== null && <span className={t.rete_ms > 1500 ? 'rosso' : ''}>{t.rete_ms > 1500 ? 'rete lenta' : 'rete buona'}</span>}</li>
        ))}
      </ul>
      <p className="nota">Un telefono con lo schermo spento risulta scollegato: riprende da solo appena si riaccende.</p>
    </section>
  )
}
