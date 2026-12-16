import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { type Plugin } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import { LANGUAGES as OCR_LANGUAGES } from './src/lib/ocrLanguages.ts'

// The text recogniser reads its language files from one folder, so they are
// served (and written to the build) under /ocr/ instead of getting hashed
// names in different places.
const LANGUAGES = Object.keys(OCR_LANGUAGES)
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

// The service worker (public/sw.js) keeps every file of the build for offline
// use, apart from the text recogniser, which is large and only kept once it
// has been used. The list is only known after the build, so it is written into
// the copy of the worker in the output, along with a build id that makes the
// browser see a new worker, and drop the old files, on every release.
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    closeBundle() {
      const out = new URL('./dist/', import.meta.url)
      const files = (readdirSync(out, { recursive: true, withFileTypes: true }) as import('node:fs').Dirent[])
        .filter((e) => e.isFile())
        .map((e) => `${e.parentPath}/${e.name}`.replaceAll('\\', '/').split('/dist/')[1].replace(/^\/+/, ''))
        .filter((f) => f !== 'sw.js' && f !== 'index.html' && f !== 'og.png' && !f.startsWith('ocr/') && !f.includes('tesseract-core') && !f.includes('heic-to') && !f.endsWith('.map'))
      const sw = new URL('sw.js', out)
      const source = readFileSync(sw, 'utf8')
        .replace("'__BUILD__'", JSON.stringify(Date.now().toString(36)))
        .replace('[/*FILES*/]', JSON.stringify(['/', ...files.map((f) => `/${f}`)]))
      writeFileSync(sw, source)
    },
  }
}

// Link previews need an absolute address for the image. Build with SITE_URL
// set (for example https://riffle.example.com) to fill it in; without it the
// path stays relative, which is fine for everything but the previews.
function siteUrl(): Plugin {
  return {
    name: 'site-url',
    transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', (process.env.SITE_URL ?? '').replace(/\/$/, '')),
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ocrData(), siteUrl(), offline()],
  // The export worker splits its code (pdf-lib, fonts), which needs modules.
  worker: { format: 'es' },
  // The browser tests in e2e/ are run by Playwright.
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
})
