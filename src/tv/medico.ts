import { useEffect, useRef, useState } from 'react'
import { chiama } from '../comune/diretta'
import { useDiagnosi, useRegistro } from '../comune/diagnosi'
import { useSessione } from '../comune/sessione'
import { supabase } from '../comune/supabase'
import { ammesso, daSigle, domandaAlModello, leggiModello, promptEasyAde } from '../moduli/squizz/medico'
import { suFinita } from '../moduli/squizz/sonda'
import { accendiRimedio, firma, leggiRegistro, visita, type Fatta, type Referto } from '../moduli/squizz/visita'

// Il medico abita sulla TV: è la pagina aperta sul Mac, e il modello gira lì. Col registro spento non fa niente.

const MEDICO = `${import.meta.env.BASE_URL}medico/`
/** I telefoni scrivono entro 2,2 secondi dalla fine della domanda. */
const ASPETTA_MS = 3_000
const CERCA_MS = 90_000

/** Il modello sul Mac, se c'è. Online l'indirizzo non esiste e la risposta è no. */
const cercaModello = () => fetch(MEDICO, { signal: AbortSignal.timeout(12_000) }).then((r) => (r.ok ? r.json() : null)).then((x) => (x?.modello as string | undefined) ?? null, () => null)

/** @param occupata c'è un gioco in corso: il modello usa la stessa scheda grafica della TV, quindi parla solo nelle pause. O quando lo chiede la regia. */
export function useMedico(occupata: boolean) {
  const { profilo } = useSessione()
  const acceso = useRegistro(profilo?.id, 'tv')
  const stato = useDiagnosi()
  const ora = useRef(stato)
  ora.current = stato
  const ultima = useRef<string | null>(null)
  /** Il referto che aspetta la spiegazione. */
  const [daSpiegare, setDaSpiegare] = useState<(Fatta & { subito?: boolean }) | null>(null)

  useEffect(() => {
    if (!acceso) return
    let t: number | undefined
    const via = suFinita(() => {
      clearTimeout(t)
      t = window.setTimeout(async () => {
        const s = ora.current
        const f = s && await visita(s, ultima.current).catch(() => null)
        if (!f) return
        ultima.current = firma(f.analisi)
        if (f.id !== null && f.analisi.causa !== 'vuoto') setDaSpiegare(f)
      }, ASPETTA_MS)
    })
    return () => { via(); clearTimeout(t) }
  }, [acceso])

  // La regia vede se c'è un modello che risponde. Si cerca solo quando il medico serve.
  const chiesta = stato?.visita_il ?? null
  const llm = stato?.llm ?? null
  const serve = acceso || !!chiesta
  useEffect(() => {
    if (!serve) return
    let vivo = true
    const cerca = async () => { const m = await cercaModello(); if (vivo && m !== (ora.current?.llm ?? null)) chiama('diagnosi_regia', { azione: 'llm', valori: { modello: m } }) }
    cerca()
    const t = window.setInterval(cerca, CERCA_MS)
    return () => { vivo = false; clearInterval(t) }
  }, [serve])

  // "Visita adesso" in regia: le regole hanno già risposto lì, qui si aggiunge il modello, anche a gioco in corso.
  const vista = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (!stato) return
    const nuova = vista.current !== undefined && chiesta && chiesta !== vista.current
    vista.current = chiesta
    if (!nuova) return
    const prendi = async () => {
      const [{ data }, letto] = await Promise.all([supabase.from('diagnosi_referti').select('*').order('id', { ascending: false }).limit(1).maybeSingle(), leggiRegistro()])
      const r = data as Referto | null
      if (letto && r?.numeri.analisi && !r.spiegazione && r.causa !== 'vuoto') setDaSpiegare({ id: r.id, analisi: r.numeri.analisi, visita: letto.dati, lettura_s: letto.lettura_s, subito: true })
    }
    prendi().catch(() => undefined)
  }, [stato, chiesta])

  const ferma = !daSpiegare || !llm || (occupata && !daSpiegare.subito)
  useEffect(() => {
    if (ferma || !daSpiegare || daSpiegare.id === null) return
    const basta = new AbortController()
    const { id, analisi, visita: v, lettura_s } = daSpiegare
    const chiedi = async () => {
      const s = ora.current
      if (!s) return
      const r = await fetch(MEDICO, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(domandaAlModello(analisi, s.rimedi, lettura_s)), signal: basta.signal })
      const x = r.ok ? await r.json() as { modello: string; risposta: unknown } : null
      const dice = leggiModello(x?.risposta)
      if (!x || !dice || basta.signal.aborted) return setDaSpiegare(null)
      let spiegazione = daSigle(dice.spiegazione, analisi.pazienti)
      // Le regole non hanno rimedi e il modello sì: si accende solo se i numeri lo giustificano.
      if (!analisi.rimedi.length && ammesso(dice.rimedio, analisi)) {
        const suoi = analisi.pazienti.filter((p) => !p.tv && dice.telefoni.includes(p.sigla)).map((p) => p.chi)
        const nome = dice.rimedio, r = { nome, chi: suoi.length && nome !== 'lettura' ? suoi : ['*'] }
        spiegazione += s.da_solo && await accendiRimedio(r) === null ? ' Ho acceso il rimedio che proponeva.' : ' Propone un rimedio: lo trovi tra quelli qui accanto.'
      }
      await chiama('diagnosi_referto', { dati: { id, spiegazione, modello: x.modello, prompt: analisi.easyAde || analisi.causa === 'ignoto' ? promptEasyAde(analisi, v, s.rimedi, lettura_s, { nome: x.modello, dice: spiegazione }) : null } })
      setDaSpiegare(null)
    }
    // Interrotto da una domanda: si riprova alla prossima pausa. Se il modello non ce la fa, restano le regole.
    chiedi().catch(() => { if (!basta.signal.aborted) setDaSpiegare(null) })
    return () => basta.abort()
  }, [ferma, daSpiegare])
}
