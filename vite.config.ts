import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createReadStream, existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { rispondi } from './strumenti/medico/llm.mjs'

const ESTRATTI = process.env.ESTRATTI ?? resolve(import.meta.dirname, '../squizz-mp3/estratti')
/**
 * Sul Mac la TV trova da sola gli estratti dello Squizz, nella cartella accanto all'app: `estratti/` dà l'elenco, `estratti/<file>` il brano.
 * Vale solo per `npm run preview`: nella versione online non c'è, e la cartella si sceglie a mano.
 */
const estratti: Plugin = {
  name: 'estratti',
  configurePreviewServer(server) {
    server.middlewares.use((req, res, avanti) => {
      const file = req.url?.match(/\/estratti\/([\w-]+\.(?:mp3|m4a))?$/)
      if (!file) return avanti()
      const percorso = file[1] ? resolve(ESTRATTI, file[1]) : ESTRATTI
      if (!existsSync(percorso)) { res.statusCode = 404; return void res.end() }
      if (file[1]) { res.setHeader('content-type', 'audio/mpeg'); return void createReadStream(percorso).pipe(res) }
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(readdirSync(ESTRATTI).filter((f) => /^[\w-]+\.(mp3|m4a)$/.test(f))))
    })
  },
}

/** Il ponte tra la TV e il modello che gira sul Mac (docs/medico-squizz.md). Come gli estratti, solo con `npm run preview`. */
const medico: Plugin = {
  name: 'medico',
  configurePreviewServer(server) {
    server.middlewares.use((req, res, avanti) => { if (/\/medico\/$/.test(req.url ?? '')) void rispondi(req, res); else avanti() })
  },
}

// Tre pagine separate: ospiti (telefono), regia (tablet), tv (Mac collegato alla TV).
// Il codice della regia non finisce mai nel bundle degli ospiti.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/anticapodano-2026/',
  plugins: [react(), estratti, medico],
  build: {
    rollupOptions: {
      input: {
        ospiti: resolve(import.meta.dirname, 'index.html'),
        regia: resolve(import.meta.dirname, 'regia.html'),
        tv: resolve(import.meta.dirname, 'tv.html'),
      },
    },
  },
})
