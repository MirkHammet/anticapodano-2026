import { creaFonte } from './diretta'
import { supabase } from './supabase'

export type Movimento = { chi: string; lire: number; motivo: string; da: string; il: string }

/** Tutte le lire vinte e spese, dalla più recente: giochi, Ruota, missioni e acquisti all'asta. Il conto finale lo fa sempre `portafogli`. */
export const movimenti = creaFonte(['lire', 'asta_lotti'], async (): Promise<Movimento[] | null> => {
  const [l, a] = await Promise.all([
    supabase.from('lire').select('profilo_id, lire, motivo, riferimento, creato_il').order('id', { ascending: false }).limit(1000),
    supabase.from('asta_lotti').select('migliore, offerta, scade_il').eq('stato', 'venduto'),
  ])
  if (!l.data || !a.data) return null
  return [
    ...l.data.map((x) => ({ chi: x.profilo_id, lire: x.lire, motivo: x.motivo, da: String(x.riferimento ?? ''), il: x.creato_il })),
    ...a.data.map((x) => ({ chi: x.migliore, lire: -x.offerta, motivo: 'Comprato all\'asta', da: 'asta', il: x.scade_il })),
  ].sort((x, y) => Date.parse(y.il) - Date.parse(x.il))
}, { ogniMs: 15_000, raccogliMs: 600 })

const VOCI: [string, string][] = [
  ['squizz:veloce', 'Il più veloce allo Squizz'], ['squizz:primo', 'Primo dell\'anno allo Squizz'], ['squizz:esatto', 'Prezzo esatto a Ogay'],
  ['fotten', 'Vittorie 2-0 a Fotten'], ['tombola', 'Tombola'], ['giro', 'Ruota'], ['missione', 'Missioni comprate'], ['cambio', 'Missioni cambiate'], ['asta', 'Asta'],
]
/** Le stesse lire, una riga per provenienza: "Il più veloce allo Squizz", 7 volte, 7.000. */
export function perVoce(righe: Movimento[]) {
  const voci = new Map<string, { voce: string; volte: number; lire: number }>()
  for (const m of righe) {
    const voce = VOCI.find(([inizio]) => m.da.startsWith(inizio))?.[1] ?? m.motivo
    const v = voci.get(voce) ?? { voce, volte: 0, lire: 0 }
    voci.set(voce, { voce, volte: v.volte + 1, lire: v.lire + m.lire })
  }
  return [...voci.values()].sort((a, b) => b.lire - a.lire)
}
