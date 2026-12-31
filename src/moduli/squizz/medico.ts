import type { NomeRimedio, Rimedi } from '../../comune/diagnosi'
import type { Misura } from './sonda'

// Il medico dello Squizz: dai tempi presi dagli schermi alla causa del ritardo e al rimedio. Solo conti, senza rete e senza schermo:
// così dà la stessa risposta in regia, sulla TV e nelle prove (prove/locale/medico-regole.mjs). Il modello sul Mac spiega e propone, ma i numeri li decidono queste regole.

/** Da qui in su qualcosa non va. Tutte in millisecondi, tranne i conteggi. */
export const SOGLIE = {
  /** Una domanda che si vede così tanto dopo l'apertura "lagga": la TV l'ha già mostrata da un pezzo. */
  lenta: 1_500,
  /** Il messaggio in diretta di solito ci mette 100-400. */
  diretta: 1_200,
  /** Una lettura o una risposta così lente dicono che la rete (o il database) arranca. */
  rete: 1_500,
  /** Tempo tra l'arrivo e il disegno, e schermo fermo: telefono in affanno. */
  disegno: 600,
  blocco: 1_000,
  /** La TV ha aperto la domanda così tanto dopo il dovuto. */
  apertura: 1_500,
  /** Un problema conta se capita almeno in due domande, e in una su cinque. */
  volte: 2,
  parte: 0.2,
  /** Oltre questa parte dei telefoni non è più il telefono di qualcuno: è di tutti. */
  tutti: 0.4,
} as const

export type Causa = 'vuoto' | 'bene' | 'server' | 'tv' | 'diretta' | 'rete' | 'telefono' | 'nascosto' | 'ignoto'
export type Rimedio = { nome: NomeRimedio | 'lettura'; /** Profili, o ['*'] per tutti. */ chi: string[]; secondi?: number }
export type RigaRegistro = { chi: string; schermo: 'telefono' | 'tv'; round: number; dati: Misura; il: string }
export type Visita = {
  domande: { id: number; anno: number | null; posizione: number | null; risposte: number | null }[]
  righe: RigaRegistro[]
  errori: { chi: string; schermo: string; dati: { dice?: string; dove?: string }; il: string }[]
}
/** Un telefono (o la TV) in una riga. `sigla` è il nome che si può dire fuori di qui. */
export type Paziente = {
  chi: string; sigla: string; tv: boolean; telefono: string; rete: string | null
  domande: number; lente: number; tardi: number; perse: number
  arriva: number | null; peggio: number | null; margine: number | null; diretta: number | null; muta: number; lettura: number | null; risposta: number | null; blocco: number
  spinta: number | null; apertura: number | null; cause: Partial<Record<Causa, number>>
}
export type Analisi = {
  causa: Causa
  /** Cosa succede, con le persone scritte come <id>: `conNomi()` e `conSigle()` le traducono. */
  frase: string
  /** Cosa può fare una persona, quando l'app non può. */
  consiglio: string | null
  rimedi: Rimedio[]
  /** Da solo il medico non basta: serve chi scrive il codice. */
  easyAde: boolean
  /** Le altre cose viste, meno gravi. */
  altro: string[]
  pazienti: Paziente[]
  domande: number
}

const mediana = (v: (number | null)[]): number | null => {
  const x = v.filter((n): n is number => n !== null).sort((a, b) => a - b)
  return x.length ? Math.round((x[(x.length - 1) >> 1] + x[x.length >> 1]) / 2) : null
}
const massimo = (v: (number | null)[]): number | null => v.reduce((a, b) => (a === null ? b : b === null ? a : Math.max(a, b)), null)
const minimo = (v: (number | null)[]): number | null => v.reduce((a, b) => (a === null ? b : b === null ? a : Math.min(a, b)), null)
const oltre = (n: number | null, soglia: number) => n !== null && n > soglia
export const secondi = (ms: number | null) => (ms === null ? '?' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`)

const lagga = (m: Misura) => !m.nascosto && (oltre(m.vista ?? m.arriva, SOGLIE.lenta) || (m.margine !== null && m.margine < 0))

/** La diretta ha mancato, ma il telefono è andato a prendersi la domanda: nessuno se n'è accorto, il guasto però c'è. */
const salvata = (m: Misura) => !m.nascosto && m.come !== 'diretta' && (m.diretta === null || oltre(m.diretta, SOGLIE.diretta))

/** Perché questa domanda è arrivata tardi su questo telefono. */
export function causaDi(m: Misura): Causa | null {
  if (!lagga(m)) return m.nascosto && (m.margine ?? 0) < 0 ? 'nascosto' : salvata(m) ? 'diretta' : null
  // Senza rete, o con letture lente, la diretta non c'entra: è lenta anche lei per lo stesso motivo.
  if (m.rete_giu || m.letture_perse || oltre(m.lettura, SOGLIE.rete) || oltre(m.risposta, SOGLIE.rete * 2)) return 'rete'
  if (oltre((m.vista ?? m.arriva) - m.arriva, SOGLIE.disegno) || oltre(m.blocco, SOGLIE.blocco)) return 'telefono'
  if (m.come !== 'diretta' || m.diretta === null || oltre(m.diretta, SOGLIE.diretta)) return 'diretta'
  return 'ignoto'
}

function pazienti({ domande, righe }: Visita): Paziente[] {
  const gruppi = new Map<string, RigaRegistro[]>()
  for (const r of righe) gruppi.set(`${r.schermo} ${r.chi}`, [...(gruppi.get(`${r.schermo} ${r.chi}`) ?? []), r])
  let n = 0
  return [...gruppi.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, sue]) => {
    const m = sue.map((r) => r.dati), tv = sue[0].schermo === 'tv', ultima = m[m.length - 1]
    // Persa = ne ha viste prima e dopo, ma non quella.
    const viste = sue.map((r) => r.round), da = Math.min(...viste), a = Math.max(...viste)
    const cause: Paziente['cause'] = {}
    if (!tv) for (const x of m) { const c = causaDi(x); if (c) cause[c] = (cause[c] ?? 0) + 1 }
    return {
      chi: sue[0].chi, sigla: tv ? 'TV' : `T${++n}`, tv, telefono: ultima.telefono, rete: ultima.rete,
      domande: m.length, lente: m.filter(lagga).length, tardi: m.filter((x) => lagga(x) && (x.margine ?? 0) < 0).length, perse: domande.filter((d) => d.id > da && d.id < a && !viste.includes(d.id)).length,
      arriva: mediana(m.map((x) => x.vista ?? x.arriva)), peggio: massimo(m.filter((x) => !x.nascosto).map((x) => x.vista ?? x.arriva)), margine: minimo(m.filter((x) => !x.nascosto).map((x) => x.margine)),
      diretta: mediana(m.map((x) => x.diretta)), muta: m.filter((x) => x.diretta === null).length, lettura: mediana(m.map((x) => x.lettura)), risposta: mediana(m.map((x) => x.risposta)), blocco: Math.max(...m.map((x) => x.blocco)),
      spinta: mediana(m.map((x) => x.spinta)), apertura: mediana(m.map((x) => x.apertura)), cause,
    }
  })
}

const chiSono = (p: Paziente[]) => `${p.slice(0, 4).map((x) => `<${x.chi}>`).join(', ')}${p.length > 4 ? ` e altri ${p.length - 4}` : ''}`
/** Quanto tempo per leggere serve perché il più lento arrivi in tempo. */
const letturaPer = (p: Paziente[], ora: number) => Math.min(4.5, Math.max(3.5, Math.ceil((ora + Math.max(0, -(minimo(p.map((x) => x.margine)) ?? 0)) / 1000) * 2) / 2))

/** @param attivi i rimedi già accesi: se il ritardo resta anche con loro, serve easy-ade. */
export function analizza(v: Visita, attivi: Rimedi = {}, lettura_s = 2.5): Analisi {
  const tutti = pazienti(v), telefoni = tutti.filter((p) => !p.tv), tv = tutti.find((p) => p.tv)
  const base = { rimedi: [] as Rimedio[], consiglio: null, easyAde: false, altro: [] as string[], pazienti: tutti, domande: v.domande.length }
  if (!telefoni.length) return { ...base, causa: 'vuoto', frase: 'Non c\'è ancora niente da guardare: tieni acceso il registro e gioca un paio di domande.' }

  const conta = (p: Paziente, c: Causa) => (p.cause[c] ?? 0) >= SOGLIE.volte && (p.cause[c] ?? 0) >= p.domande * SOGLIE.parte
  const malati = (c: Causa) => telefoni.filter((p) => conta(p, c))
  const molti = (p: Paziente[]) => p.length >= 2 && p.length >= telefoni.length * SOGLIE.tutti
  const chi = (p: Paziente[]) => (molti(p) ? ['*'] : p.map((x) => x.chi))
  const conRitardo = telefoni.filter((p) => ['rete', 'diretta', 'telefono', 'ignoto'].some((c) => conta(p, c as Causa)))
  /** Un rimedio acceso da almeno due domande lente dello stesso telefono non ha funzionato. */
  const inutile = (nome: NomeRimedio, p: Paziente[]) => p.some((x) => {
    const da = attivi[nome]?.[x.chi] ?? attivi[nome]?.['*']
    return !!da && v.righe.filter((r) => r.chi === x.chi && r.schermo === 'telefono' && Date.parse(r.il) > Date.parse(da) + 20_000 && lagga(r.dati)).length >= SOGLIE.volte
  })
  const trovati: Omit<Analisi, 'altro' | 'pazienti' | 'domande'>[] = []

  // Sono lenti tutti, TV compresa: non è il telefono di nessuno.
  const rete = malati('rete')
  const lentaLaTv = !!tv && (oltre(tv.spinta, SOGLIE.rete) || oltre(tv.lettura, SOGLIE.rete))
  if (lentaLaTv) trovati.push({
    causa: 'server', easyAde: true, consiglio: 'Controlla la linea di casa con un altro sito dal Mac. Se il resto va, è il database.',
    frase: `Il database (o la linea di casa) è lento per tutti, TV compresa: ci mette ${secondi(massimo([tv!.spinta, tv!.lettura]))} a rispondere al Mac.`,
    rimedi: conRitardo.length && lettura_s < 4.5 ? [{ nome: 'lettura', chi: ['*'], secondi: letturaPer(conRitardo, lettura_s) }] : [],
  })
  if (tv && tv.domande >= SOGLIE.volte && oltre(tv.apertura, SOGLIE.apertura) && !lentaLaTv) trovati.push({
    causa: 'tv', rimedi: [], easyAde: oltre(tv.blocco, SOGLIE.blocco), consiglio: 'Ricarica la pagina della TV sul Mac: riprende da dov\'era. Chiudi ciò che sul Mac non serve.',
    frase: `È la TV che apre le domande in ritardo: ${secondi(tv.apertura)} dopo il dovuto${oltre(tv.blocco, SOGLIE.blocco) ? `, e la pagina si è bloccata fino a ${secondi(tv.blocco)}` : ''}.`,
  })
  const diretta = malati('diretta')
  if (diretta.length) {
    const provato = inutile('fitto', diretta), sordi = diretta.filter((p) => p.muta >= SOGLIE.volte && !attivi.ricollega?.[p.chi] && !attivi.ricollega?.['*'])
    trovati.push({
      causa: 'diretta', easyAde: provato, consiglio: null,
      frase: `La rete va, ma gli avvisi in diretta arrivano tardi ${molti(diretta) ? `a quasi tutti (${diretta.length} telefoni su ${telefoni.length})` : `a ${chiSono(diretta)}`}: domanda vista anche ${secondi(massimo(diretta.map((p) => p.peggio)))} dopo l'apertura.${provato ? ' La rilettura fitta è già accesa e non basta.' : ''}`,
      rimedi: [...(provato ? [] : [{ nome: 'fitto' as const, chi: chi(diretta) }]), ...(sordi.length ? [{ nome: 'ricollega' as const, chi: chi(sordi) }] : [])],
    })
  }
  if (rete.length && !lentaLaTv) trovati.push({
    causa: 'rete', easyAde: molti(rete) && lettura_s >= 4.5, consiglio: `${molti(rete) ? 'Chi può passi' : `${chiSono(rete)}: conviene passare`} dal Wi-Fi ai dati, o il contrario.`,
    frase: `È lenta la rete di ${molti(rete) ? `quasi tutti (${rete.length} telefoni su ${telefoni.length})` : chiSono(rete)}: domanda vista anche ${secondi(massimo(rete.map((p) => p.peggio)))} dopo l'apertura, il resto va.`,
    // Per uno o due telefoni non si rallenta la serata a tutti.
    rimedi: molti(rete) && lettura_s < 4.5 ? [{ nome: 'lettura', chi: ['*'], secondi: letturaPer(rete, lettura_s) }] : [],
  })
  const lenti = malati('telefono')
  if (lenti.length) {
    const provato = inutile('leggero', lenti)
    trovati.push({
      causa: 'telefono', easyAde: provato, consiglio: 'Chiudere le altre app aperte, o ricaricare la pagina.',
      frase: `La domanda arriva in tempo, ma il telefono di ${chiSono(lenti)} non riesce a disegnarla: resta fermo fino a ${secondi(massimo(lenti.map((p) => p.blocco)))}.${provato ? ' Gli schermi leggeri sono già accesi e non bastano.' : ''}`,
      rimedi: provato ? [] : [{ nome: 'leggero', chi: lenti.map((p) => p.chi) }],
    })
  }
  const strani = malati('ignoto')
  if (strani.length) trovati.push({ causa: 'ignoto', rimedi: [], easyAde: true, consiglio: null, frase: `Le domande arrivano tardi a ${chiSono(strani)}, ma né la rete né la diretta né il telefono risultano lenti.` })
  const spenti = malati('nascosto')
  if (spenti.length) trovati.push({ causa: 'nascosto', rimedi: [], easyAde: false, consiglio: 'Basta tenere l\'app aperta davanti.', frase: `Non è un ritardo: ${chiSono(spenti)} aveva lo schermo spento o un'altra app davanti quando è arrivata la domanda.` })

  const [primo, ...resto] = trovati
  if (primo) return { ...base, ...primo, altro: resto.map((t) => t.frase), rimedi: [...primo.rimedi, ...resto.flatMap((t) => t.rimedi)].filter((r, i, l) => l.findIndex((x) => x.nome === r.nome) === i), easyAde: primo.easyAde || resto.some((t) => t.easyAde) }
  const lente = telefoni.reduce((s, p) => s + p.lente, 0)
  return {
    ...base, causa: 'bene',
    frase: `Tutto a posto: nelle ultime ${v.domande.length} domande i ${telefoni.length} telefoni le hanno viste di solito ${secondi(mediana(telefoni.map((p) => p.arriva)))} dopo l'apertura${lente ? `, con ${lente === 1 ? 'un ritardo isolato' : `${lente} ritardi isolati`}` : ''}.`,
  }
}

/** Il modello può proporre un rimedio, ma si accende solo se i numeri lo giustificano. */
export function ammesso(nome: string, a: Analisi): nome is Rimedio['nome'] {
  const t = a.pazienti.filter((p) => !p.tv)
  if (nome === 'fitto') return t.some((p) => p.muta > 0 || oltre(p.diretta, SOGLIE.diretta / 2))
  if (nome === 'ricollega') return t.some((p) => p.muta >= SOGLIE.volte)
  if (nome === 'leggero') return t.some((p) => oltre(p.blocco, SOGLIE.blocco / 2))
  if (nome === 'lettura') return t.filter((p) => p.margine !== null && p.margine < 500).length >= 2
  return false
}

export const NOMI_RIMEDI: Record<Rimedio['nome'], string> = {
  fitto: 'Rilettura fitta', leggero: 'Schermi leggeri', lettura: 'Più tempo per leggere', ricollega: 'Riapri la diretta',
}
export const NOMI_CAUSE: Record<Causa, string> = {
  vuoto: 'Niente da guardare', bene: 'Tutto a posto', server: 'Database o linea di casa', tv: 'La TV', diretta: 'Avvisi in diretta', rete: 'Rete dei telefoni', telefono: 'Telefono in affanno', nascosto: 'Schermo spento', ignoto: 'Causa da trovare',
}
export const conNomi = (testo: string, nome: (id: string) => string) => testo.replace(/<([0-9a-f-]{36})>/g, (_, id) => nome(id))
/** Per ciò che esce di casa: T1, T2... al posto delle persone. */
export const conSigle = (testo: string, p: Paziente[]) => conNomi(testo, (id) => p.find((x) => x.chi === id && !x.tv)?.sigla ?? 'un telefono')
/** Il contrario: il modello parla di T3, la regia legge il nome. */
export const daSigle = (testo: string, p: Paziente[]) => testo.replace(/\bT(\d{1,2})\b/g, (t) => { const x = p.find((y) => y.sigla === t); return x ? `<${x.chi}>` : t })

/** Una riga per schermo, solo numeri. Tempi in millisecondi. */
export function tabella(p: Paziente[]): string {
  const n = (x: number | null) => (x === null ? '-' : String(x))
  return ['schermo | tipo | rete | domande | lente | tardi | perse | vista mediana | vista peggiore | margine minimo | diretta mediana | diretta mai arrivata | lettura | risposta | blocco massimo | cause',
    ...p.map((x) => [x.sigla, x.telefono, x.rete ?? '-', x.domande, x.lente, x.tardi, x.perse, n(x.arriva), n(x.peggio), n(x.margine), n(x.diretta), x.muta, n(x.lettura), n(x.risposta), x.blocco,
      x.tv ? `apre la domanda in ${n(x.spinta)}, ${n(x.apertura)} dopo il dovuto` : Object.entries(x.cause).map(([c, q]) => `${c} ${q}`).join(', ') || '-'].join(' | '))].join('\n')
}

const DOVE: Record<Causa, string> = {
  vuoto: '', bene: '', nascosto: '',
  server: '`private.squizz_avanza()`, `squizz_chiudi()` e `squizz_punti_anno()` (ultime versioni in supabase/migrations), e quante letture partono alla chiusura di una domanda (`creaFonte` in src/comune/diretta.ts, chi ascolta `punti` e `lire`)',
  tv: 'src/tv/App.tsx e src/moduli/squizz/Tv.tsx (cosa blocca la pagina), poi la spinta in `useSquizz()`',
  diretta: 'src/comune/collegamento.ts (un canale su tutto lo schema: ogni cambio si controlla per ogni telefono) e il paracadute in src/moduli/squizz/motore.ts. Da valutare: mandare la domanda nuova con un messaggio broadcast, che non passa dalle tabelle',
  rete: 'il paracadute e i tentativi in src/moduli/squizz/motore.ts, e quanto pesa ciò che si scarica alla chiusura di una domanda',
  telefono: 'src/moduli/squizz/Ospite.tsx e src/ospiti/App.tsx (si ridisegnano quattro o cinque volte al secondo), le figure 3D in src/comune/figura/',
  ignoto: 'src/moduli/squizz/motore.ts e src/moduli/squizz/sonda.ts: può mancare una misura',
}

/** Il messaggio da incollare a easy-ade su Discord. Il canale lo leggono tutti: niente nomi, niente contenuti delle domande. */
export function promptEasyAde(a: Analisi, v: Visita, attivi: Rimedi, lettura_s: number, modello?: { nome: string; dice: string } | null): string {
  const accesi = [...Object.entries(attivi).filter(([, x]) => Object.keys(x ?? {}).length).map(([n, x]) => `${NOMI_RIMEDI[n as NomeRimedio].toLowerCase()} (${x!['*'] ? 'tutti' : `telefoni: ${Object.keys(x!).length}`})`), ...(lettura_s > 2.5 ? [`${lettura_s} s per leggere la domanda invece di 2,5`] : [])]
  const errori = [...new Set(v.errori.map((e) => `${e.schermo}: ${e.dati.dice ?? '?'}${e.dati.dove ? ` (${e.dati.dove})` : ''}`))].slice(0, 5)
  return [
    'lavoro Anticapodano: ritardi nello Squizz che il medico non risolve da solo. Regole di 5-regole-di-lavoro.md, niente spoiler (Mirko e Zan giocano). PR unica verso claude/project-thread-edjtd6 di MirkHammet/anticapodano-2026; leggi prima il CLAUDE.md e docs/medico-squizz.md. Niente database vero, pubblicazione o Mac.',
    '',
    `**Cosa succede**: ${conSigle(a.frase, a.pazienti)}`,
    ...a.altro.map((x) => `Anche: ${conSigle(x, a.pazienti)}`),
    `**Rimedi già accesi**: ${accesi.join(', ') || 'nessuno'}`,
    ...(modello ? [`**Il modello sul Mac (${modello.nome}) dice**: ${conSigle(modello.dice, a.pazienti)}`] : []),
    ...(errori.length ? [`**Errori in pagina**: ${errori.join('; ')}`] : []),
    '',
    `**Numeri delle ultime ${a.domande} domande** (millisecondi; margine negativo = si vede quando si può già rispondere):`,
    '```', tabella(a.pazienti), '```',
    ...(DOVE[a.causa] ? [`**Da dove partire**: ${DOVE[a.causa]}.`] : []),
    '**Cosa serve**: trova la causa, riproducila in locale (`prove/locale/mac.sh medico` imita la diretta in ritardo) e correggila col cambiamento più piccolo che la toglie. Punti, regole e tempi dello Squizz restano come sono. Nella PR: causa, prima e dopo coi numeri, migrazioni.',
  ].join('\n')
}

/** Ciò che si chiede al modello sul Mac. Solo sigle e numeri: anche se il modello non fosse in casa, non uscirebbe niente di nessuno. */
export function domandaAlModello(a: Analisi, attivi: Rimedi, lettura_s: number) {
  const rimedi = Object.entries(attivi).filter(([, x]) => Object.keys(x ?? {}).length).map(([n]) => n)
  return {
    sistema: `Sei il tecnico di un quiz di gruppo che si gioca coi telefoni durante una festa. Trovi perché le domande arrivano in ritardo.
Come funziona: la TV chiede al server (Supabase) di aprire la domanda; i telefoni la ricevono da un avviso in diretta (Realtime) e, se dopo un secondo tace, vanno a leggerla. Si può rispondere ${lettura_s} secondi dopo l'apertura.
Le cause possibili: server (lento per tutti, TV compresa), tv (la TV apre tardi), diretta (la rete va, gli avvisi no), rete (letture lente su qualche telefono), telefono (arriva in tempo ma il telefono è bloccato), nascosto (schermo spento), ignoto, bene.
I rimedi possibili: fitto (rileggere spesso senza aspettare la diretta), ricollega (riaprire la diretta), leggero (niente animazioni), lettura (più secondi per leggere, vale per tutti), nessuno.
Le regole automatiche hanno già dato un parere: confermalo o correggilo guardando i numeri. Non inventare numeri né cause che la tabella non mostra. Scrivi in italiano semplice, per chi non è un tecnico: al massimo tre frasi brevi. Chiama i telefoni con la loro sigla (T1, T2).
Rispondi solo con un oggetto JSON: {"causa": "...", "spiegazione": "...", "rimedio": "...", "telefoni": ["T1"], "sicurezza": "alta|media|bassa"}. In "telefoni" metti quelli a cui serve il rimedio, vuoto se serve a tutti.`,
    utente: `Parere delle regole: ${a.causa}. ${conSigle(a.frase, a.pazienti)}${a.altro.length ? ` Anche: ${a.altro.map((x) => conSigle(x, a.pazienti)).join(' ')}` : ''}
Rimedi già accesi: ${rimedi.join(', ') || 'nessuno'}.
Ultime ${a.domande} domande, tempi in millisecondi. "margine" = quanto mancava al via quando la domanda si è vista, negativo = tardi.
${tabella(a.pazienti)}`,
  }
}
export type RispostaModello = { causa: string; spiegazione: string; rimedio: string; telefoni: string[]; sicurezza: string }
/** Un modello piccolo sbaglia spesso la forma: si tiene ciò che si capisce, o niente. */
export function leggiModello(x: unknown): RispostaModello | null {
  const r = x as Partial<RispostaModello> | null
  if (!r || typeof r.spiegazione !== 'string' || r.spiegazione.trim().length < 8) return null
  return {
    causa: typeof r.causa === 'string' ? r.causa : 'ignoto', spiegazione: r.spiegazione.trim().slice(0, 700), rimedio: typeof r.rimedio === 'string' ? r.rimedio : 'nessuno',
    telefoni: Array.isArray(r.telefoni) ? r.telefoni.filter((t): t is string => typeof t === 'string') : [], sicurezza: typeof r.sicurezza === 'string' ? r.sicurezza : 'bassa',
  }
}
