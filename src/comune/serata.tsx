import { Fragment, createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { direttaViva, suCambio, suDiretta } from './collegamento'
import { creaFonte, useFonte } from './diretta'
import { supabase } from './supabase'
import { rimisuraOrologio, simulaOra, sincronizzaOrologio } from './orologio'
import type { RigaClassifica, Serata } from './tipi'

type Contesto = { serata: Serata | null; collegato: boolean }
const ContestoSerata = createContext<Contesto>({ serata: null, collegato: true })
export const useSerata = () => useContext(ContestoSerata)

/** Chi cambia la serata da questo schermo vede subito l'effetto, senza aspettare che il cambio torni indietro. */
let ricevi: ((s: Serata) => void) | null = null
export const serataCambiata = (s: Serata) => ricevi?.(s)

const OGNI_MS = 6_000
const SCADUTO_MS = 20_000
/** Con la diretta viva la lettura di controllo basta ogni tanto. */
const CALMA_MS = 25_000

/**
 * Un solo collegamento per pagina allo stato della serata.
 * Realtime dà l'aggiornamento immediato; il controllo periodico (più fitto se la diretta cade) copre i buchi della rete mobile,
 * dove il collegamento in diretta può cadere senza avvisare.
 */
export function ProviderSerata({ children }: { children: ReactNode }) {
  const [serata, setSerata] = useState<Serata | null>(null)
  const [collegato, setCollegato] = useState(true)
  const ultimo = useRef(Date.now())

  useEffect(() => {
    let vivo = true
    let inCorso = false
    // Un messaggio vecchio arrivato in ritardo non deve riportare indietro lo stato, né l'orologio di prova.
    let accettata = 0
    const accetta = (nuova: Serata) => {
      const il = Date.parse(nuova.aggiornato_il)
      if (il < accettata) return
      accettata = il
      simulaOra(nuova.ora_scarto_ms ?? 0)
      setSerata(nuova)
    }

    ricevi = accetta

    const carica = async () => {
      if (inCorso) return
      inCorso = true
      try {
        const { data } = await supabase.from('serata').select('*').eq('id', 1)
          .abortSignal(AbortSignal.timeout(5_000)).maybeSingle()
        if (!vivo) return
        if (data) {
          accetta(data as Serata)
          ultimo.current = Date.now()
        }
      } finally {
        inCorso = false
        if (vivo) setCollegato(direttaViva() || Date.now() - ultimo.current < SCADUTO_MS)
      }
    }
    const controlla = () => { if (!direttaViva() || Date.now() - ultimo.current > CALMA_MS) carica() }
    const torna = () => {
      if (document.visibilityState !== 'visible') return
      carica()
      rimisuraOrologio()
    }

    carica()
    sincronizzaOrologio()
    const via = [
      suCambio((c) => { if (c.table === 'serata' && c.eventType === 'UPDATE') accetta(c.new as Serata) }),
      suDiretta(carica),
    ]
    const t = window.setInterval(controlla, OGNI_MS)
    const tOra = window.setInterval(rimisuraOrologio, 10 * 60_000)
    document.addEventListener('visibilitychange', torna)
    window.addEventListener('online', torna)
    return () => {
      vivo = false
      ricevi = null
      clearInterval(t)
      clearInterval(tOra)
      document.removeEventListener('visibilitychange', torna)
      window.removeEventListener('online', torna)
      via.forEach((f) => f())
    }
  }, [])

  // Entrando o uscendo dalla modalità test ogni schermo riparte da zero: i dati di prima non c'entrano più. Lo stesso quando
  // si sposta l'orologio di prova: gli orari nel database si sono spostati con lui, e ciò che era già comparso può tornare.
  return <ContestoSerata.Provider value={{ serata, collegato }}><Fragment key={`${serata?.prova} ${serata?.ora_scarto_ms ?? 0}`}>{children}</Fragment></ContestoSerata.Provider>
}

const classifica = creaFonte(['punti', 'profili'], async () => {
  const { data } = await supabase.from('classifica').select('*').order('totale', { ascending: false }).order('nome')
  return data as RigaClassifica[] | null
}, { ogniMs: 10_000, raccogliMs: 400 })
/** Classifica generale. I cambi ravvicinati (dieci risposte insieme) fanno partire una sola lettura. */
export const useClassifica = (): RigaClassifica[] | null => useFonte(classifica)[0]
