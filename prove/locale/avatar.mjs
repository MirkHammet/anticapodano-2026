// Dalla foto sul telefono all'avatar fatto dalla TV. Serve un volto, che non sta nel repository:
// VOLTO=/percorso/foto.jpg ... prove/locale/avvia.sh avatar
import { apri, esito, fine, foto, leggi, scheda, tasto } from './attrezzi.mjs'

const tv = await apri('tv.html', 0, { width: 1920, height: 1080 })
await tasto(tv, 'Accendi la TV').click()
const [regia, tel] = await Promise.all([apri('regia.html', 0, { width: 1152, height: 720 }), apri('', 1, { width: 375, height: 700 })])
const modelli = []
tel.on('request', (r) => r.url().includes('/avatar/') && modelli.push(r.url()))
await tasto(tel, 'Start').click(); await tel.getByRole('menuitem', { name: 'La mia faccia' }).click()
const inizio = Date.now()
await tel.locator('input[type=file]').setInputFiles(process.env.VOLTO)
await tel.getByAltText('Il tuo personaggio').or(tel.getByRole('img', { name: 'Il tuo personaggio' })).first().waitFor({ timeout: 45000 })
esito('avatar fatto dalla TV', true, `${Math.round((Date.now() - inizio) / 1000)} s`)
await foto(tel, 'avatar-telefono')
const [f] = await leggi('facce')
esito('misure', f.faccia.length < 150000 && f.avatar.length < 200000, `foto ${f.faccia.length}, avatar ${f.avatar.length}`)
// Il personaggio 3D: salvato dalla TV, leggero, e disegnato sul telefono senza i modelli che servono a crearlo.
await tel.locator('.faccia-figura canvas:not([hidden])').waitFor({ timeout: 15000 })
const [m] = await leggi('avatar_modelli')
esito('personaggio 3D', m.modello.length < 700000 && JSON.parse(m.modello).snodi.length === 12, `${m.modello.length} caratteri`)
const pieni = () => tel.evaluate(() => new Promise((ok) => requestAnimationFrame(() => {
  const c = document.querySelector('.faccia-figura canvas'), t = document.createElement('canvas')
  t.width = c.width; t.height = c.height
  const x = t.getContext('2d')
  x.drawImage(c, 0, 0)
  ok(x.getImageData(0, 0, t.width, t.height).data.reduce((s, v, i) => s + (i % 4 === 3 && v > 200 ? 1 : 0), 0) / t.width / t.height)
})))
let parte = 0
for (let i = 0; i < 20 && parte < 0.05; i++) { parte = await pieni(); await tel.waitForTimeout(40) }
esito('si vede sul telefono', parte > 0.05 && parte < 0.8, `${Math.round(parte * 100)}% del riquadro`)
for (const n of ['esulta', 'forza']) { while (!(await tel.locator('.faccia-figura button').innerText()).toLowerCase().includes(n === 'forza' ? 'grosso' : n)) await tel.locator('.faccia-figura button').click(); await tel.waitForTimeout(600); await foto(tel, `avatar-telefono-${n}`) }
esito('il telefono non scarica i modelli', !modelli.length)
await scheda(regia, 'Facce, test')
await regia.getByAltText('Avatar di P1').waitFor({ timeout: 15000 }); await foto(regia, 'avatar-regia')
await fine()
