// Un ospite non deve poter comandare la serata, darsi punti o leggere segreti e domande.
// Uso: INVITO=... node prove/permessi.mjs
const URL_ = 'https://zusyxuhszfxjoxpdjpdp.supabase.co'
const CHIAVE = 'sb_publishable_gDqALbaOfWy3MHV9UUB1CA_L3QizZKc'
const { INVITO } = process.env
const giro = Date.now().toString(36)
// Casuale: il repository è pubblico e tra i profili di prova c'è anche una regia.
const PASSWORD = (crypto.randomUUID() + crypto.randomUUID()).replaceAll('-', '')
let falliti = 0
const esito = (n, ok, x = '') => { if (!ok) falliti++; console.log(ok ? 'ok  ' : 'FAIL', n, x) }
const accesso = (corpo) => fetch(`${URL_}/functions/v1/accesso`, { method: 'POST', headers: { apikey: CHIAVE, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
const token = async (nome) => (await (await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: CHIAVE, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${nome}@ospiti.anticapodano.app`, password: PASSWORD }) })).json())
const rest = async (via, t, opz = {}) => {
  const r = await fetch(`${URL_}/rest/v1/${via}`, { ...opz, headers: { apikey: CHIAVE, ...(t ? { Authorization: `Bearer ${t}` } : {}), 'Content-Type': 'application/json', Prefer: 'return=representation', ...opz.headers } })
  return { stato: r.status, corpo: await r.json().catch(() => null) }
}
const negato = (r) => r.stato >= 400 || (Array.isArray(r.corpo) && r.corpo.length === 0)

esito('senza invito non si entra', (await accesso({ nome: `prova-${giro}-x`, chiave: PASSWORD, invito: 'boh' })).status === 403)
esito('invito ospite', (await accesso({ nome: `prova-${giro}-o`, chiave: PASSWORD, invito: INVITO })).ok)
esito('nome già preso', (await accesso({ nome: `Prova ${giro} O`, chiave: 'f'.repeat(64), invito: INVITO })).status === 409)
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
for (const tab of ['squizz_videogiochi', 'squizz_cartoni', 'squizz_colonne', 'squizz_citazioni', 'missioni', 'houston_prezzi']) esito(`ospite non legge bozze.${tab}`, negato(await rest(`${tab}?select=*`, t, { headers: { 'Accept-Profile': 'bozze' } })))
for (const f of ['squizz_regia', 'rota_regia', 'asta_regia', 'missioni_regia', 'gacha_regia', 'anni_regia', 'icone_regia', 'fotten_regia', 'tutorial_regia']) esito(`ospite non usa ${f}`, negato(await rest(`rpc/${f}`, t, { method: 'POST', body: '{"azione":"azzera","valori":{"anno":1990}}' })))
esito('ospite non scrive risultati di Fotten', negato(await rest('rpc/fotten_risultato', t, { method: 'POST', body: '{"dati":{}}' })))
for (const tab of ['rota_penitenze', 'missioni_decisioni', 'fotten_tv']) esito(`ospite non legge ${tab}`, negato(await rest(`${tab}?select=*`, t)))
for (const f of ['missioni_elenco', 'squizz_scorte']) esito(`ospite: ${f} non dice niente`, !JSON.stringify((await rest(`rpc/${f}`, t, { method: 'POST', body: '{}' })).corpo).match(/"restano":[1-9]|"stato"/))
esito('ospite non accende il test', negato(await rest('rpc/prova_regia', t, { method: 'POST', body: '{"azione":"accendi"}' })))
esito('ospite non carica materiale', negato(await rest('rpc/bozze_carica', t, { method: 'POST', body: '{"prova":true,"tabella":"icone","righe":[]}' })))
for (const [schema, tab] of [['bozze_test', 'missioni'], ['materiale', 'missioni'], ['bozze', 'icone']]) esito(`ospite non legge ${schema}.${tab}`, negato(await rest(`${tab}?select=*`, t, { headers: { 'Accept-Profile': schema } })))
esito('ospite non cambia prova', negato(await rest('serata?id=eq.1', t, { method: 'PATCH', body: '{"prova":true}' })))
esito('ospite non cambia la scorta', negato(await rest('gadget?id=eq.1', t, { method: 'PATCH', body: '{"copie":50}' })))
esito('ospite non si dà una pallina', negato(await rest('palline', t, { method: 'POST', body: JSON.stringify({ profilo_id: s.user.id, gioco: 'x', motivo: 'x' }) })))
esito('ospite legge i gadget', (await rest('gadget?select=id', t)).corpo?.length === 18)
esito('senza accesso niente comandi', negato(await rest('rpc/squizz_avanza', null, { method: 'POST', body: '{}' })) && negato(await rest('rpc/missioni_azione', null, { method: 'POST', body: '{"azione":"avanza"}' })))
for (const tab of ['serata', 'profili', 'punti', 'classifica', 'impostazioni', 'gadget', 'missioni', 'rota_giri', 'asta_lotti', 'portafogli', 'palline', 'scambi', 'gacha_stato', 'antinatale_gacha', 'gadget_immagini', 'facce', 'anni_stato', 'icone_stato', 'icone_scontri', 'fotten_stato', 'fotten_incontri', 'tutorial_stato']) esito(`senza accesso non si legge ${tab}`, negato(await rest(`${tab}?select=*`)))
// Tombola: eventi e cartelle li dà solo tombola_vedi(), e di una casella coperta dice solo che c'è.
for (const [schema, tab] of [['bozze', 'tombola_voci'], ['private', 'tombola_eventi'], ['private', 'tombola_cartelle']]) esito(`ospite non legge ${schema}.${tab}`, negato(await rest(`${tab}?select=*`, t, { headers: { 'Accept-Profile': schema } })))
esito('ospite non comanda la tombola', negato(await rest('rpc/tombola_regia', t, { method: 'POST', body: '{"azione":"azzera"}' })))
for (const tab of ['tombola_stato', 'tombola_partita', 'tombola_chiamate', 'tombola_segnalazioni', 'tombola_premi']) esito(`senza accesso non si legge ${tab}`, negato(await rest(`${tab}?select=*`)))
process.exit(falliti ? 1 : 0)
