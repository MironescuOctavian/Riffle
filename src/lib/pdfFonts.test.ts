import fontkit from '@pdf-lib/fontkit'
import { readFileSync } from 'node:fs'
import { PDFDocument, degrees, rgb } from 'pdf-lib'
import { describe, expect, it, vi } from 'vitest'
import { NOTO_RANGES, inNoto } from './fontCoverage'
import { createFaces, setPainter, type FontFile } from './pdfFonts'
import { DEFAULT_OPTIONS } from './stamp'
import { applyOptions } from './stampPdf'

const dir = new URL('../../node_modules/@fontsource/noto-sans/files/', import.meta.url)
const file = (name: FontFile) => readFileSync(new URL(`noto-sans-${name}-normal.woff`, dir))
const load = async (name: FontFile) => file(name)

const names = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes)

describe('font coverage table', () => {
  it('matches what the bundled font files can draw', () => {
    for (const weight of ['400', '700'] as const) {
      const has = new Set<number>()
      for (const sub of ['latin', 'latin-ext'] as const) {
        const font = fontkit.create(file(`${sub}-${weight}` as FontFile))
        for (const code of font.characterSet) has.add(code)
      }
      for (const [from, to] of NOTO_RANGES) {
        for (let code = from; code <= to; code++) expect(has.has(code), `U+${code.toString(16)}`).toBe(true)
      }
    }
  })

  it('has the Romanian letters and not Cyrillic', () => {
    for (const c of 'ăâîșțĂÂÎȘȚ') expect(inNoto(c.codePointAt(0)!)).toBe(true)
    expect(inNoto('П'.codePointAt(0)!)).toBe(false)
  })
})

describe('createFaces', () => {
  it('uses plain Helvetica for text it can draw, with no font embedded', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([300, 200])
    const faces = createFaces(doc, () => {
      throw new Error('the font must not be loaded')
    })
    const face = await faces.forText('Paid in full é')
    face.draw(page, 'Paid in full é', { x: 10, y: 10, size: 12 })
    expect(names(await doc.save({ useObjectStreams: false }))).not.toContain('NotoSans')
  })

  it('embeds Noto Sans for Romanian text and draws it', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([300, 200])
    const text = 'Plătit în întregime, Șoseaua Mare, ț'
    const face = await createFaces(doc, load).forText(text)
    face.draw(page, text, { x: 10, y: 10, size: 12, color: rgb(0, 0, 0) })

    const saved = await doc.save({ useObjectStreams: false })
    expect(names(saved)).toContain('NotoSans')
    // It still opens, with the page intact.
    expect((await PDFDocument.load(saved)).getPageCount()).toBe(1)
  })

  it('measures a mixed string as the sum of its runs', async () => {
    const doc = await PDFDocument.create()
    const face = await createFaces(doc, load).forText('aț')
    // "a" is in the Latin file and "ț" in Latin Extended.
    const both = face.width('aț', 20)
    expect(both).toBeCloseTo(face.width('a', 20) + face.width('ț', 20), 6)
    expect(both).toBeGreaterThan(face.width('a', 20))
  })

  it('moves along the baseline when the text is turned', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([300, 200])
    const face = await createFaces(doc, load).forText('aț')
    // Smoke test: a turned mixed-font string draws without throwing.
    face.draw(page, 'aț', { x: 50, y: 50, size: 14, rotate: degrees(45) })
    expect((await doc.save({ useObjectStreams: false })).length).toBeGreaterThan(0)
  })

  it('shares one embedded font between calls', async () => {
    const doc = await PDFDocument.create()
    const faces = createFaces(doc, load)
    expect(await faces.forText('ț')).toBe(await faces.forText('ă'))
    expect(await faces.forText('ț', true)).not.toBe(await faces.forText('ț'))
  })
})

describe('a Romanian watermark', () => {
  it('is drawn instead of rejected', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([400, 300])
    await applyOptions(
      doc,
      { ...DEFAULT_OPTIONS, watermark: { ...DEFAULT_OPTIONS.watermark, enabled: true, text: 'CONFIDENȚIAL' } },
      undefined,
      createFaces(doc, load),
    )
    expect(names(await doc.save({ useObjectStreams: false }))).toContain('NotoSans')
  })

  it('draws other scripts as a picture, stored once', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([400, 300])
    doc.addPage([400, 300])
    const paint = vi.fn(async () => ({ png: PNG, width: 4, height: 1.2, left: 0.1, bottom: 0.3 }))
    setPainter({ measure: () => 3.5, paint })
    try {
      await applyOptions(
        doc,
        { ...DEFAULT_OPTIONS, watermark: { ...DEFAULT_OPTIONS.watermark, enabled: true, text: 'Привет' } },
        undefined,
        createFaces(doc, load),
      )
    } finally {
      setPainter(undefined)
    }
    expect(paint).toHaveBeenCalledExactlyOnceWith('Привет', true, 'rgb(128 128 128)')
    expect(names(await doc.save({ useObjectStreams: false }))).toContain('/Subtype /Image')
  })
})

// A 1x1 PNG.
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
)
