import { createClient } from '@supabase/supabase-js'
import { richiesta } from './richieste'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  global: { fetch: richiesta },
  // Battito fitto: un collegamento caduto in silenzio si scopre in pochi secondi (vedi collegamento.ts).
  realtime: { heartbeatIntervalMs: 8_000 },
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'anticapodano-2026-sessione' },
})
