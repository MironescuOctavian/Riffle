import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { type Plugin } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'

// The text recogniser reads its language files from one folder, so they are
// served (and written to the build) under /ocr/ instead of getting hashed
// names in different places.
const LANGUAGES = ['eng', 'ron']
const dataFile = (code: string) =>
  new URL(`./node_modules/@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`, import.meta.url)

function ocrData(): Plugin {
  return {
    name: 'ocr-data',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const code = LANGUAGES.find((c) => req.url?.split('?')[0] === `/ocr/${c}.traineddata.gz`)
        if (!code) return next()
        res.setHeader('Content-Type', 'application/gzip')
        res.end(readFileSync(dataFile(code)))
      })
    },
    generateBundle() {
      for (const code of LANGUAGES) {
        this.emitFile({ type: 'asset', fileName: `ocr/${code}.traineddata.gz`, source: readFileSync(dataFile(code)) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ocrData()],
  // The export worker splits its code (pdf-lib, fonts), which needs modules.
  worker: { format: 'es' },
  // The browser tests in e2e/ are run by Playwright.
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
})
