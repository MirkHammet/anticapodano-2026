import { supabase } from '../../comune/supabase'
import { useDiretta } from '../../comune/diretta'
import { adesso } from '../../comune/orologio'
import type { Esito } from '../squizz/motore'
import type { Offerta } from '../asta/motore'

// Le statistiche della classifica in TV. Tutto si ricava da ciò che i giochi hanno già scritto: niente tabelle in più.

type Dati = {
  persone: { id: string; nome: string }[]
  punti: { profilo_id: string; punti: number; gioco: string; motivo: string; creato_il: string }[]
  /** Solo domande chiuse che danno punti, dalla prima all'ultima. */
  round: { tipo: string; soluzione: string | null; esiti: Esito[] }[]
  giri: { profilo_id: string; esito: string; valore: number | null }[]
  offerte: Offerta[][]
  lire: Record<string, number>
  /** Solo pezzi usciti stasera, senza quelli vinti all'Antinatale. */
  pezzi: { profilo_id: string; gadget_id: number; oro: boolean }[]
  /** Incontri del torneo già giocati, in ordine. */
  incontri: { a: string; b: string; vincitore: string | null; round_a: number; round_b: number }[]
}
export type Riga = {
  id: string; nome: string; posto: number; totale: number
  /** Posti guadagnati (o persi, se negativo) e punti fatti nell'ultima ora. */
  mossa: number; ultimaOra: number
  squizz: { risposte: number; giuste: number; primo: number; serie: number }
  /** `errore`: scarto medio in percentuale, null se non ha mai scritto un prezzo. */
  houston: { indovinati: number; podi: number; errore: number | null }
  missioni: { riuscite: number; sgamate: number; vuoto: number }
  /** `punti` e `vinte` (lire): saldo della Ruota. `lire`: quante ne ha adesso. */
  rota: { giri: number; punti: number; vinte: number; lire: number }
  gadget: { pezzi: number; modelli: number; oro: number }
  /** `round`: vinti meno persi. `fila`: vittorie consecutive. */
  fotten: { giocati: number; vinti: number; round: number; fila: number }
  primato: { titolo: string; dice: string } | null
}

const somma = (v: number[]) => v.reduce((s, x) => s + x, 0)
const media = (v: number[]) => v.length ? somma(v) / v.length : null
/** Posto di ognuno: a pari punti stesso posto, come nella vista `classifica`. */
const posti = (totali: Map<string, number>) => (id: string) => 1 + [...totali.values()].filter((x) => x > totali.get(id)!).length
const conta = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`

export function calcola(d: Dati, ora: number): Riga[] {
  const recente = (p: { creato_il: string }) => Date.parse(p.creato_il) > ora - 3_600_000
  const punti = (id: string, quali: (p: Dati['punti'][number]) => boolean) => somma(d.punti.filter((p) => p.profilo_id === id && quali(p)).map((p) => p.punti))
  const quanti = (id: string, motivo: string) => d.punti.filter((p) => p.profilo_id === id && p.gioco === 'missioni' && p.motivo === motivo).length
  const posto = posti(new Map(d.persone.map((p) => [p.id, punti(p.id, () => true)])))
  const prima = posti(new Map(d.persone.map((p) => [p.id, punti(p.id, (x) => !recente(x))])))
  // Nella prima ora di gioco partivano tutti pari: nessuno ha guadagnato o perso posti.
  const iniziata = d.punti.some((p) => !recente(p))

  const prezzi = d.round.filter((r) => r.tipo === 'prezzo' && r.soluzione).map((r) => {
    const giusto = Number(r.soluzione)
    return r.esiti.filter((e) => e.valore !== null).map((e) => ({ p: e.p, ok: e.ok, ms: e.ms, scarto: Math.abs(e.valore! - giusto) / giusto * 100 }))
      .sort((a, b) => a.scarto - b.scarto || a.ms - b.ms)
  })
  const altre = d.round.filter((r) => r.tipo !== 'prezzo').map((r) => ({ tipo: r.tipo, esiti: r.esiti, veloci: r.esiti.filter((e) => e.ok).sort((a, b) => a.ms - b.ms) }))

  const conti = d.persone.map(({ id, nome }) => {
    const risposte = d.round.flatMap((r) => r.esiti.filter((e) => e.p === id))
    const scelte = altre.flatMap((r) => r.esiti.filter((e) => e.p === id))
    let fila = 0, serie = 0
    for (const r of d.round) { fila = r.esiti.some((e) => e.p === id && e.ok) ? fila + 1 : 0; serie = Math.max(serie, fila) }
    const scarti = prezzi.flatMap((r) => r.filter((e) => e.p === id).map((e) => Math.min(999, e.scarto)))
    const veloci = scelte.filter((e) => e.ok).map((e) => e.ms / 1000)
    const mieiGiri = d.giri.filter((g) => g.profilo_id === id)
    const saldo = (esito: string) => somma(mieiGiri.filter((g) => g.esito === esito).map((g) => g.valore ?? 0))
    const miei = d.pezzi.filter((p) => p.profilo_id === id)
    const botte = d.incontri.filter((i) => i.a === id || i.b === id)
    let vittorie = 0, filaBotte = 0
    for (const i of botte) { vittorie = i.vincitore === id ? vittorie + 1 : 0; filaBotte = Math.max(filaBotte, vittorie) }
    const mieOfferte = d.offerte.map((l) => l.filter((o) => o.p === id))
    const riga: Riga = {
      id, nome, posto: posto(id), totale: punti(id, () => true),
      mossa: iniziata ? prima(id) - posto(id) : 0, ultimaOra: punti(id, recente),
      squizz: { risposte: risposte.length, giuste: risposte.filter((e) => e.ok).length, primo: altre.filter((r) => r.veloci[0]?.p === id).length, serie },
      houston: { indovinati: prezzi.flat().filter((e) => e.p === id && e.ok).length, podi: prezzi.filter((r) => r.slice(0, 3).some((e) => e.p === id)).length, errore: media(scarti) },
      missioni: { riuscite: quanti(id, 'Missione riuscita'), sgamate: quanti(id, 'Missione sgamata'), vuoto: quanti(id, 'Accusa infondata') },
      rota: { giri: mieiGiri.length, punti: saldo('punti'), vinte: saldo('lire'), lire: d.lire[id] ?? 0 },
      gadget: { pezzi: miei.length, modelli: new Set(miei.map((p) => p.gadget_id)).size, oro: miei.filter((p) => p.oro).length },
      fotten: { giocati: botte.length, vinti: botte.filter((i) => i.vincitore === id).length, round: somma(botte.map((i) => (i.round_a - i.round_b) * (i.a === id ? 1 : -1))), fila: filaBotte },
      primato: null,
    }
    return {
      riga,
      sbagliate: scelte.filter((e) => !e.ok).length,
      velocita: veloci.length >= 5 ? media(veloci) : null,
      secondo: altre.filter((r) => r.veloci[1]?.p === id).length,
      brani: altre.filter((r) => ['brano', 'cartone', 'colonna'].includes(r.tipo) && r.veloci.some((e) => e.p === id)).length,
      rilanci: mieOfferte.flat().length,
    }
  })

  // Un primato vale solo se è vero: vince chi ha davvero il valore più alto, e solo se è l'unico.
  type C = (typeof conti)[number]
  const PRIMATI: [string, (c: C) => number | null, (c: C) => string][] = [
    ['Dito più veloce del West', (c) => c.velocita && -c.velocita, (c) => `${c.velocita!.toFixed(1).replace('.', ',')} secondi a risposta giusta`],
    ['Con calma, eh', (c) => c.velocita, (c) => `${c.velocita!.toFixed(1).replace('.', ',')} secondi a risposta giusta`],
    ['Eterno secondo', (c) => c.secondo, (c) => `${conta(c.secondo, 'volta', 'volte')} a un pelo dal primo`],
    ['Orecchio assoluto', (c) => c.brani, (c) => conta(c.brani, 'brano riconosciuto', 'brani riconosciuti')],
    ['Fuori mercato', (c) => c.riga.houston.errore, (c) => `prezzi sbagliati in media del ${Math.round(c.riga.houston.errore!)}%`],
    ['Digos', (c) => c.riga.missioni.sgamate, (c) => conta(c.riga.missioni.sgamate, 'missione sgamata', 'missioni sgamate')],
    ['Fischi per fiaschi', (c) => c.riga.missioni.vuoto, (c) => conta(c.riga.missioni.vuoto, 'sgamata a vuoto', 'sgamate a vuoto')],
    ['Agente segreto', (c) => c.riga.missioni.riuscite, (c) => conta(c.riga.missioni.riuscite, 'missione riuscita', 'missioni riuscite')],
    ['Bucio de culo', (c) => Math.max(0, c.riga.rota.vinte), (c) => `${c.riga.rota.vinte / 1000}.000 lire vinte alla Ruota`],
    ['Sfiga certificata', (c) => Math.max(0, -c.riga.rota.vinte), (c) => `${-c.riga.rota.vinte / 1000}.000 lire perse alla Ruota`],
    ['Mani bucate', (c) => c.rilanci, (c) => conta(c.rilanci, 'rilancio all\'asta', 'rilanci all\'asta')],
    ['Re dei doppioni', (c) => c.riga.gadget.pezzi - c.riga.gadget.modelli, (c) => conta(c.riga.gadget.pezzi - c.riga.gadget.modelli, 'gacha doppio', 'gacha doppi')],
    ['Mani pesanti', (c) => c.riga.fotten.vinti, (c) => conta(c.riga.fotten.vinti, 'incontro vinto', 'incontri vinti')],
    ['Sacco da boxe', (c) => c.riga.fotten.giocati - c.riga.fotten.vinti, (c) => conta(c.riga.fotten.giocati - c.riga.fotten.vinti, 'incontro senza vincere', 'incontri senza vincere')],
    ['Infallibile al contrario', (c) => c.sbagliate, (c) => conta(c.sbagliate, 'risposta sbagliata', 'risposte sbagliate')],
    ['In serie', (c) => c.riga.squizz.serie >= 3 ? c.riga.squizz.serie : 0, (c) => `${c.riga.squizz.serie} giuste di fila`],
  ]
  const vinti = PRIMATI.flatMap(([titolo, valore, dice]) => {
    const v = conti.flatMap((c) => { const x = valore(c); return x === null || x === 0 ? [] : [{ c, x }] }).sort((a, b) => b.x - a.x)
    // Con un solo giocatore in gara non è un primato, tranne per ciò che si conta.
    if (!v.length || v[0].x === v[1]?.x || (v.length === 1 && titolo === 'Con calma, eh')) return []
    return [{ id: v[0].c.riga.id, titolo, dice: dice(v[0].c) }]
  })
  for (const c of conti) c.riga.primato = vinti.find((v) => v.id === c.riga.id) ?? null
  return conti.map((c) => c.riga).sort((a, b) => a.posto - b.posto || a.nome.localeCompare(b.nome))
}

/** Solo per la TV: legge tutte le domande della serata, troppo per un telefono in rete mobile. */
export function useStatistiche(): Riga[] | null {
  const [righe] = useDiretta(['punti', 'lire', 'palline', 'fotten_incontri'], async () => {
    const [p, pt, r, g, l, w, z, f] = await Promise.all([
      supabase.from('profili').select('id, nome'),
      supabase.from('punti').select('profilo_id, punti, gioco, motivo, creato_il'),
      supabase.from('squizz_round').select('tipo, soluzione, esiti').eq('stato', 'chiuso').not('anno', 'in', '(1,1989)').neq('tipo', 'videogioco').order('id'),
      supabase.from('rota_giri').select('profilo_id, esito, valore').eq('annullato', false).lt('fermo_il', new Date(adesso()).toISOString()),
      supabase.from('asta_lotti').select('offerte').neq('stato', 'annullato'),
      supabase.from('portafogli').select('profilo_id, lire'),
      supabase.from('palline').select('profilo_id, gadget_id, oro').not('aperta_il', 'is', null).not('consegnata_il', 'is', null).neq('gioco', 'antinatale'),
      supabase.from('fotten_incontri').select('a, b, vincitore, round_a, round_b').eq('stato', 'fatto').order('giocato_il'),
    ])
    if (!p.data || !pt.data || !r.data || !g.data || !l.data || !w.data || !z.data || !f.data) return null
    return calcola({
      persone: p.data, punti: pt.data, round: r.data as Dati['round'], giri: g.data, offerte: l.data.map((x) => x.offerte as Offerta[]),
      lire: Object.fromEntries(w.data.map((x) => [x.profilo_id, x.lire])),
      pezzi: z.data, incontri: f.data,
    }, adesso())
  }, 10_000, { raccogliMs: 800 })
  return righe
}
