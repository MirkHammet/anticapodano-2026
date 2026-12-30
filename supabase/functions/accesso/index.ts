// Funzione edge "accesso": si entra col solo nome, senza password. Tre casi:
// - nome nuovo e codice d'invito: crea il profilo. La `chiave` la inventa il telefono e fa da password: la conosce solo lui,
//   così chi perde la rete a metà iscrizione riprova e rientra. Senza codici in impostazioni le iscrizioni sono chiuse.
// - `ingresso`, il codice di un link personale fatto dalla regia: vale una volta e un'ora, e ridà il profilo a chi ha cambiato telefono.
// - nome che esiste già: col solo invito non si entra mai. Unica eccezione la regia col SUO codice, per aprire TV e tablet.
// Negli ultimi due casi risponde un gettone usa e getta, che il client scambia con la sessione (verifyOtp).
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Deve restare identica a src/comune/slug.ts.
export function slugNome(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
}

export function emailDaSlug(slug: string): string {
  return `${slug}@ospiti.anticapodano.app`
}

function risposta(stato: number, corpo: Record<string, unknown>): Response {
  return new Response(JSON.stringify(corpo), {
    status: stato,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function chiaveSegreta(): string {
  const nuove = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (nuove) {
    try {
      const k = JSON.parse(nuove)['default']
      if (k) return k
    } catch (_) { /* si passa alla chiave legacy */ }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return risposta(405, { errore: 'metodo' })

  let corpo: { nome?: string; chiave?: string; invito?: string; ingresso?: string }
  try {
    corpo = await req.json()
  } catch (_) {
    return risposta(400, { errore: 'richiesta', messaggio: 'Richiesta non valida' })
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, chiaveSegreta(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  /** Un gettone per entrare come questa persona, senza toccare la sua password. */
  const conGettone = async (id: string) => {
    const { data: u } = await admin.auth.admin.getUserById(id)
    const { data: l } = u.user?.email ? await admin.auth.admin.generateLink({ type: 'magiclink', email: u.user.email }) : { data: null }
    const gettone = l?.properties?.hashed_token
    return gettone ? risposta(200, { gettone }) : risposta(500, { errore: 'server', messaggio: 'Accesso non riuscito, riprova' })
  }

  if (corpo.ingresso !== undefined) {
    const codice = String(corpo.ingresso)
    const { data: chi } = /^[0-9a-f]{64}$/.test(codice) ? await admin.rpc('ingresso_usa', { codice }) : { data: null }
    return chi ? conGettone(chi) : risposta(403, { errore: 'ingresso', messaggio: 'Questo link è scaduto o già usato: fattene dare un altro dalla regia' })
  }

  const nome = String(corpo.nome ?? '').trim().replace(/\s+/g, ' ')
  const chiave = String(corpo.chiave ?? '')
  const invito = String(corpo.invito ?? '').trim()
  const slug = slugNome(nome)

  if (!nome || nome.length > 40 || !slug) {
    return risposta(400, { errore: 'nome', messaggio: 'Scrivi un nome (massimo 40 caratteri)' })
  }
  if (!/^[0-9a-f]{64}$/.test(chiave)) {
    return risposta(400, { errore: 'chiave', messaggio: 'Ricarica la pagina e riprova' })
  }

  const { data: imp, error: errImp } = await admin
    .from('impostazioni')
    .select('chiave, valore')
    .in('chiave', ['codice_invito', 'codice_regia'])
  if (errImp) return risposta(500, { errore: 'server', messaggio: 'Impostazioni non leggibili' })
  const valori = Object.fromEntries((imp ?? []).map((r) => [r.chiave, r.valore]))

  // Due link diversi: quello degli invitati e quello della regia. Il nome da solo non dà mai i poteri di regia.
  const regia = !!valori.codice_regia && invito === valori.codice_regia
  const preso = () => risposta(409, { errore: 'esiste', messaggio: 'Questo nome è già preso. Se sei tu e hai cambiato telefono, fatti dare dalla regia il link per rientrare.' })

  const { data: esistente } = await admin.from('profili').select('id, ruolo').eq('slug', slug).maybeSingle()
  if (esistente) return regia && esistente.ruolo === 'staff' ? conGettone(esistente.id) : preso()

  if (!valori.codice_invito && !valori.codice_regia) {
    return risposta(403, { errore: 'chiuse', messaggio: 'Le iscrizioni sono chiuse. Se eri già dei nostri, fatti dare dalla regia il link per rientrare.' })
  }
  if (!regia && (!valori.codice_invito || invito !== valori.codice_invito)) {
    return risposta(403, { errore: 'invito', messaggio: 'Serve il link di invito che ti ha mandato Mirko' })
  }

  const email = emailDaSlug(slug)
  const { data: creato, error: errCrea } = await admin.auth.admin.createUser({
    email,
    password: chiave,
    email_confirm: true,
    app_metadata: { slug },
    user_metadata: { nome },
  })
  if (errCrea || !creato.user) {
    return preso()
  }

  const { error: errProfilo } = await admin.from('profili').insert({
    id: creato.user.id,
    nome,
    slug,
    ruolo: regia ? 'staff' : 'ospite',
  })
  if (errProfilo) {
    await admin.auth.admin.deleteUser(creato.user.id)
    return risposta(500, { errore: 'server', messaggio: 'Profilo non creato, riprova' })
  }

  return risposta(200, { ok: true })
})
