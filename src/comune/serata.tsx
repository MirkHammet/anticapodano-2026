import { Fragment, createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { rimisuraOrologio, sincronizzaOrologio } from './orologio'
import type { RigaClassifica, Serata } from './tipi'

type Contesto = { serata: Serata | null; collegato: boolean }
const ContestoSerata = createContext<Contesto>({ serata: null, collegato: true })
export const useSerata = () => useContext(ContestoSerata)

const OGNI_MS = 6_000
const SCADUTO_MS = 20_000

/**
 * Un solo collegamento per pagina allo stato della serata.
 * Realtime dà l'aggiornamento immediato; il controllo ogni 6 secondi copre i buchi della rete mobile,
 * dove il collegamento in diretta può cadere senza avvisare.
 */
export function ProviderSerata({ children }: { children: ReactNode }) {
  const [serata, setSerata] = useState<Serata | null>(null)
  const [collegato, setCollegato] = useState(true)
  const ultimo = useRef(Date.now())

  useEffect(() => {
    let vivo = true
    let inCorso = false
    // Un messaggio vecchio arrivato in ritardo non deve riportare indietro lo stato.
    const accetta = (nuova: Serata) =>
      setSerata((v) => (v && Date.parse(v.aggiornato_il) > Date.parse(nuova.aggiornato_il) ? v : nuova))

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
        setCollegato(Date.now() - ultimo.current < SCADUTO_MS)
      } finally {
        inCorso = false
      }
    }
    const torna = () => {
      if (document.visibilityState !== 'visible') return
      carica()
      rimisuraOrologio()
    }

    carica()
    sincronizzaOrologio()
    const canale = supabase
      .channel('serata')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'serata' }, (p) => accetta(p.new as Serata))
      .subscribe()
    const t = window.setInterval(carica, OGNI_MS)
    const tOra = window.setInterval(rimisuraOrologio, 10 * 60_000)
    document.addEventListener('visibilitychange', torna)
    window.addEventListener('online', torna)
    return () => {
      vivo = false
      clearInterval(t)
      clearInterval(tOra)
      document.removeEventListener('visibilitychange', torna)
      window.removeEventListener('online', torna)
      supabase.removeChannel(canale)
    }
  }, [])

  // Entrando o uscendo dalla modalità test ogni schermo riparte da zero: i dati di prima non c'entrano più.
  return <ContestoSerata.Provider value={{ serata, collegato }}><Fragment key={String(serata?.prova)}>{children}</Fragment></ContestoSerata.Provider>
}

/** Classifica generale. I cambi ravvicinati (dieci risposte insieme) fanno partire una sola lettura. */
export function useClassifica(): RigaClassifica[] | null {
  const [righe, setRighe] = useState<RigaClassifica[] | null>(null)
  useEffect(() => {
    let vivo = true
    let attesa: number | undefined
    const carica = async () => {
      const { data } = await supabase.from('classifica').select('*').order('totale', { ascending: false }).order('nome')
      if (vivo && data) setRighe(data as RigaClassifica[])
    }
    const presto = () => {
      clearTimeout(attesa)
      attesa = window.setTimeout(carica, 600)
    }
    carica()
    const canale = supabase
      .channel(`punti-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'punti' }, presto)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profili' }, presto)
      .subscribe()
    const t = window.setInterval(carica, 10_000)
    return () => {
      vivo = false
      clearTimeout(attesa)
      clearInterval(t)
      supabase.removeChannel(canale)
    }
  }, [])
  return righe
}
