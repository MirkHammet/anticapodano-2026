// Un ospite non deve poter comandare la serata, darsi punti o leggere segreti e domande.
// Uso: INVITO=... node prove/permessi.mjs
const URL_ = 'https://zusyxuhszfxjoxpdjpdp.supabase.co'
const CHIAVE = 'sb_publishable_gDqALbaOfWy3MHV9UUB1CA_L3QizZKc'
const { INVITO } = process.env
const giro = Date.now().toString(36)
// Casuale: il repository è pubblico e tra i profili di prova c'è anche una regia.
const PASSWORD = crypto.randomUUID()
let falliti = 0
const esito = (n, ok, x = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', n, x) }
const accesso = (corpo) => fetch(`${URL_}/functions/v1/accesso`, { method: 'POST', headers: { apikey: CHIAVE, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
const token = async (nome) => (await (await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: CHIAVE, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${nome}@ospiti.anticapodano.app`, password: PASSWORD }) })).json())
const rest = async (via, t, opz = {}) => {
  const r = await fetch(`${URL_}/rest/v1/${via}`, { ...opz, headers: { apikey: CHIAVE, ...(t ? { Authorization: `Bearer ${t}` } : {}), 'Content-Type': 'application/json', Prefer: 'return=representation', ...opz.headers } })
  return { stato: r.status, corpo: await r.json().catch(() => null) }
}
const negato = (r) => r.stato >= 400 || (Array.isArray(r.corpo) && r.corpo.length === 0)

esito('senza invito non si entra', (await accesso({ nome: `prova-${giro}-x`, password: PASSWORD, invito: 'boh' })).status === 403)
esito('invito ospite', (await accesso({ nome: `prova-${giro}-o`, password: PASSWORD, invito: INVITO })).ok)
esito('nome già preso', (await accesso({ nome: `Prova ${giro} O`, password: 'altra-password', invito: INVITO })).status === 409)
const s = await token(`prova-${giro}-o`)
const t = s.access_token
esito('ospite legge la serata', (await rest('serata?select=*', t)).corpo?.length === 1)
esito('ospite non comanda la serata', negato(await rest('serata?id=eq.1', t, { method: 'PATCH', body: '{"modulo":"classifica"}' })))
esito('ospite non si dà punti', negato(await rest('punti', t, { method: 'POST', body: JSON.stringify({ profilo_id: s.user.id, punti: 100, gioco: 'regia', motivo: 'x', assegnato_da: s.user.id }) })))
esito('ospite non si promuove', negato(await rest(`profili?id=eq.${s.user.id}`, t, { method: 'PATCH', body: '{"ruolo":"staff"}' })))
esito('ospite non legge i codici', negato(await rest('impostazioni?select=*', t)))
esito('ospite non legge le bozze', negato(await rest('squizz_domande?select=*', t, { headers: { 'Accept-Profile': 'bozze' } })))
for (const tab of ['musica_stato', 'musica_tv', 'musica_playlist']) esito(`ospite non vede ${tab}`, negato(await rest(`${tab}?select=*`, t)))
esito('ospite non comanda la musica', negato(await rest('musica_stato?id=eq.1', t, { method: 'PATCH', body: '{"modo":"ferma"}' })))
esito('ospite non cambia le playlist', negato(await rest('musica_playlist', t, { method: 'POST', body: '{"anno":0,"uri":"spotify:playlist:provaprova"}' })))
esito('ospite non legge i brani', negato(await rest('squizz_brani?select=*', t, { headers: { 'Accept-Profile': 'bozze' } })))
esito('ospite non vede lo stato della TV', negato(await rest('tv_stato?select=*', t)))
for (const tab of ['serata', 'profili', 'punti', 'classifica', 'impostazioni']) esito(`senza accesso non si legge ${tab}`, negato(await rest(`${tab}?select=*`)))
process.exit(falliti ? 1 : 0)
