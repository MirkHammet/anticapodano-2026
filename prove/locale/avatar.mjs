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
await tel.getByAltText('Il tuo personaggio').waitFor({ timeout: 45000 })
esito('avatar fatto dalla TV', true, `${Math.round((Date.now() - inizio) / 1000)} s`)
await foto(tel, 'avatar-telefono')
const [f] = await leggi('facce')
esito('misure', f.faccia.length < 150000 && f.avatar.length < 200000, `foto ${f.faccia.length}, avatar ${f.avatar.length}`)
esito('il telefono non scarica i modelli', !modelli.length)
await scheda(regia, 'Facce, test')
await regia.getByAltText('Avatar di P1').waitFor({ timeout: 15000 }); await foto(regia, 'avatar-regia')
await fine()
