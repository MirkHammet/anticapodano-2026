import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

/**
 * Tiene aggiornato ciò che `leggi` restituisce: subito a ogni cambio nelle tabelle indicate, e comunque ogni `ogniMs`,
 * perché sulla rete mobile la diretta può cadere senza avvisare. Se `leggi` restituisce null si tiene il dato di prima.
 */
export function useDiretta<T>(tabelle: string[], leggi: () => Promise<T | null>, ogniMs = 4_000): [T | null, () => void] {
  const [dati, setDati] = useState<T | null>(null)
  const lettore = useRef(leggi)
  lettore.current = leggi
  const giro = useRef(0)
  const carica = useCallback(async () => {
    const mio = ++giro.current
    const nuovi = await lettore.current().catch(() => null)
    // Una lettura partita prima di un'altra è già vecchia.
    if (nuovi !== null && mio === giro.current) setDati(nuovi)
  }, [])
  const chiave = tabelle.join()
  useEffect(() => {
    let attesa: number | undefined
    const presto = () => {
      clearTimeout(attesa)
      attesa = window.setTimeout(carica, 60)
    }
    const torna = () => { if (document.visibilityState === 'visible') carica() }
    carica()
    const canale = supabase.channel(`diretta-${Math.random().toString(36).slice(2)}`)
    for (const table of chiave.split(',')) canale.on('postgres_changes', { event: '*', schema: 'public', table }, presto)
    canale.subscribe()
    const t = window.setInterval(carica, ogniMs)
    document.addEventListener('visibilitychange', torna)
    window.addEventListener('online', torna)
    return () => {
      giro.current++
      clearTimeout(attesa)
      clearInterval(t)
      document.removeEventListener('visibilitychange', torna)
      window.removeEventListener('online', torna)
      supabase.removeChannel(canale)
    }
  }, [chiave, ogniMs, carica])
  return [dati, carica]
}

/** Chiama una funzione del server. Restituisce null se è andata, altrimenti il messaggio da mostrare. */
export async function chiama(funzione: string, valori: Record<string, unknown> = {}): Promise<string | null> {
  const { error } = await supabase.rpc(funzione, valori).abortSignal(AbortSignal.timeout(6_000))
  if (!error) return null
  // P0001 = messaggio scritto da noi nel database, già in italiano.
  return error.code === 'P0001' ? error.message : 'Non è arrivato. Riprova.'
}
