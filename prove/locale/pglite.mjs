// Le prove senza PostgreSQL né PostgREST: PGlite è un Postgres vero dentro Node, e qui sopra c'è quanto basta di PostgREST. Lo usa mac.sh.
// node pglite.mjs motore <nome>   prova un motore SQL        node pglite.mjs api <porta>   serve il database agli schermi (DIRETTA=si imita Realtime, DIECI=si aggiunge cinque invitati, TOLTO=si toglie il medico dello Squizz)
// Solo in locale: i gettoni si leggono, non si verificano.
import http from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const [modo, cosa] = process.argv.slice(2)
const QUI = import.meta.dirname, MIGRAZIONI = `${QUI}/../../supabase/migrations`
/** I comandi di psql, come \echo, qui non servono. */
const leggi = (f) => readFileSync(f, 'utf8').replace(/^\\.*$/gm, '')
const db = new PGlite()
/** Ogni file come una sessione nuova, com'è con psql. */
const esegui = async (f) => { await db.exec('reset role; reset all; discard temp'); await db.exec(leggi(f)) }
await esegui(`${QUI}/finto-supabase.sql`)
for (const f of readdirSync(MIGRAZIONI).sort()) {
  try { await esegui(`${MIGRAZIONI}/${f}`) } catch (e) { console.log('FAIL migrazione', f, e.message); process.exit(1) }
}
// TOLTO=si: come dopo aver tolto il medico dello Squizz dal database.
if (process.env.TOLTO) await esegui(`${QUI}/../../strumenti/medico/togli.sql`)
if (modo === 'motore') {
  try { await esegui(`${QUI}/${cosa}.sql`); console.log('ok   motore', cosa); process.exit(0) } catch (e) { console.log('FAIL motore', cosa, e.message, e.where ?? ''); process.exit(1) }
}
for (const f of ['squizz', 'giochi', 'finto-materiale', ...(process.env.DIECI ? ['dieci'] : []), ...(process.env.DIRETTA ? ['finta-diretta'] : [])]) await esegui(`${QUI}/${f}.sql`)
await db.exec('reset role; reset all; discard temp; set search_path = public')

const tipi = {}, funz = {}
for (const r of (await db.query(`select table_name t, column_name c, udt_schema||'.'||udt_name u from information_schema.columns where table_schema='public'`)).rows) (tipi[r.t] ??= {})[r.c] = r.u.replace('pg_catalog.', '')
for (const r of (await db.query(`select proname n, proargnames a, array(select format_type(x,null) from unnest(string_to_array(proargtypes::text,' ')::oid[]) x) t, proretset s, format_type(prorettype,null) r, typtype k from pg_proc p join pg_type y on y.oid=prorettype where pronamespace='public'::regnamespace`)).rows) funz[r.n] = r
const q = (s) => `"${s.replace(/"/g, '')}"`
const OP = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }
function cond(col, v, t, par) {
  let non = ''
  if (v.startsWith('not.')) { non = 'not '; v = v.slice(4) }
  const i = v.indexOf('.'), op = v.slice(0, i), x = v.slice(i + 1), c = q(col), u = tipi[t][col]
  if (op === 'is') return `${non}(${c} is ${x === 'null' ? 'null' : x === 'true' ? 'true' : 'false'})`
  if (op === 'like') { par.push(x.replace(/\*/g, '%')); return `${non}(${c}::text like $${par.length})` }
  if (op === 'in') { const l = x.slice(1, -1).split(',').filter(Boolean).map((y) => { par.push(y.replace(/^"|"$/g, '')); return `$${par.length}::text::${u}` }); return `${non}(${c} in (${l.join() || 'null'}))` }
  if (!OP[op]) throw new Error('operatore ' + op)
  par.push(x); return `${non}(${c} ${OP[op]} $${par.length}::text::${u})`
}
const fissi = new Set(['select', 'order', 'limit', 'on_conflict', 'columns', 'offset'])
http.createServer(async (req, res) => {
  let corpo = ''; for await (const c of req) corpo += c
  const url = new URL(req.url, 'http://x'), P = url.pathname.slice(1), pref = req.headers.prefer ?? ''
  const manda = (s, o) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)) }
  let claims = null; try { claims = Buffer.from(req.headers.authorization.split(' ')[1].split('.')[1], 'base64url').toString() } catch { /* anon */ }
  try {
    const uscita = await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true), set_config('role', $2, true)`, [claims ?? '', claims && JSON.parse(claims).sub ? 'authenticated' : 'anon'])
      const par = []
      if (P.startsWith('rpc/')) {
        const f = funz[P.slice(4)]; if (!f) throw new Error('funzione ' + P)
        const b = corpo ? JSON.parse(corpo) : {}
        const a = Object.entries(b).map(([k, v]) => { const t = f.t[f.a.indexOf(k)]; par.push(v === null ? null : /json/.test(t) ? JSON.stringify(v) : Array.isArray(v) ? `{${v.join()}}` : String(v)); return `${q(k)} => $${par.length}::text::${t}` })
        const ch = `public.${q(f.n)}(${a.join()})`
        if (f.r === 'void') { await tx.query(`select ${ch}`, par); return [204] }
        if (f.s) return [200, (await tx.query(`select coalesce(json_agg(to_json(x)),'[]') j from ${ch} x`, par)).rows[0].j]
        return [200, (await tx.query(`select to_json(${ch}) j`, par)).rows[0].j]
      }
      const t = P; if (!tipi[t]) throw new Error('tabella ' + t)
      const dove = [...url.searchParams].filter(([k]) => !fissi.has(k)).map(([k, v]) => k === 'or' ? `(${v.slice(1, -1).split(',').map((y) => { const i = y.indexOf('.'); return cond(y.slice(0, i), y.slice(i + 1), t, par) }).join(' or ')})` : cond(k, v, t, par))
      const w = dove.length ? ` where ${dove.join(' and ')}` : ''
      if (req.method === 'GET' || req.method === 'HEAD') {
        const sel = url.searchParams.get('select') ?? '*'
        const cols = sel.replace(/\w+!\w+\((\w+)\)/g, (_, c) => `EMB_${c}`).split(',').map((c) => c.trim()).filter(Boolean).map((c) => c === '*' ? '*' : c.startsWith('EMB_') ? `(select json_build_object('${c.slice(4)}', z.${q(c.slice(4))}) from public.profili z where z.id = profilo_id) as profili` : q(c))
        const ord = (url.searchParams.get('order') ?? '').split(',').filter(Boolean).map((o) => { const [c, ...d] = o.split('.'); return `${q(c)} ${d.includes('desc') ? 'desc' : 'asc'}${d.includes('nullsfirst') ? ' nulls first' : d.includes('nullslast') ? ' nulls last' : ''}` })
        const lim = url.searchParams.get('limit')
        const j = (await tx.query(`select coalesce(json_agg(to_json(y)),'[]') j from (select ${cols.join()} from public.${q(t)}${w}${ord.length ? ` order by ${ord.join()}` : ''}${lim ? ` limit ${+lim}` : ''}) y`, par)).rows[0].j
        if (/pgrst\.object/.test(req.headers.accept ?? '')) return j.length === 1 ? [200, j[0]] : [406, { code: 'PGRST116', details: `Results contain ${j.length} rows`, message: 'x' }]
        return [200, j]
      }
      const righe = corpo ? [JSON.parse(corpo)].flat() : []
      const val = (k, v) => { par.push(v === null ? null : typeof v === 'object' && !(tipi[t][k].includes('_')) ? JSON.stringify(v) : Array.isArray(v) ? `{${v.join()}}` : String(v)); return `$${par.length}::text::${tipi[t][k].replace(/^_(.*)/, '$1[]')}` }
      if (req.method === 'PATCH') {
        // Chi chiede indietro la riga (la regia, a ogni cambio di modulo) la vuole subito: senza, crede che il comando non sia arrivato.
        const indietro = pref.includes('return=representation')
        const { rows } = await tx.query(`update public.${q(t)} set ${Object.entries(righe[0]).map(([k, v]) => `${q(k)} = ${val(k, v)}`).join()}${w}${indietro ? ` returning to_json(${q(t)}.*) j` : ''}`, par)
        return indietro ? [200, rows.map((r) => r.j)] : [204]
      }
      if (req.method === 'DELETE') { await tx.query(`delete from public.${q(t)}${w}`, par); return [204] }
      if (req.method === 'POST') {
        const ks = Object.keys(righe[0]); let sql = `insert into public.${q(t)} (${ks.map(q).join()}) values ${righe.map((r) => `(${ks.map((k) => val(k, r[k] ?? null)).join()})`).join()}`
        if (pref.includes('merge-duplicates')) {
          const pk = url.searchParams.get('on_conflict')?.split(',') ?? (await tx.query(`select a.attname n from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey) where i.indrelid=$1::regclass and i.indisprimary`, [`public.${t}`])).rows.map((r) => r.n)
          sql += ` on conflict (${pk.map(q).join()}) do update set ${ks.map((k) => `${q(k)} = excluded.${q(k)}`).join()}`
        }
        await tx.query(sql, par); return [201]
      }
      throw new Error('metodo ' + req.method)
    })
    manda(...uscita)
  } catch (e) { if (!e.code?.startsWith?.('P0')) console.error(req.method, req.url.slice(0, 160), '→', e.message); manda(e.code === '42501' ? 403 : 400, { code: e.code ?? 'X', message: e.message }) }
}).listen(+cosa, '127.0.0.1', () => console.log('pronta'))
