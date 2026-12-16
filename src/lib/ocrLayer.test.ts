import { PDFArray, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, degrees } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { addTextLayer, toPageSpace, unturn } from './ocrLayer'

const frame = { x: 10, y: 20, width: 300, height: 200 }
const hex = (text: string) =>
  [...text].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join('')

async function scan(rotation = 0) {
  const doc = await PDFDocument.create()
  const page = doc.addPage([300, 200])
  page.setRotation(degrees(rotation))
  return doc.save()
}

async function content(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes)
  const entry = doc.context.lookup(doc.getPage(0).node.get(PDFName.of('Contents')))
  if (!entry) return { text: '', objects: '' }
  const streams = entry instanceof PDFArray ? entry.asArray().map((r) => doc.context.lookup(r)) : [entry]
  return {
    text: streams
      .map((s) => new TextDecoder('latin1').decode(decodePDFRawStream(s as PDFRawStream).decode()))
      .join('\n'),
    objects: JSON.stringify(doc.context.enumerateIndirectObjects().map(([, o]) => o.toString())),
  }
}

describe('toPageSpace', () => {
  it('puts the displayed top left at the top left of an upright page', () => {
    expect(toPageSpace(0, 0, { ...frame, rotation: 0 })).toEqual([10, 220])
    expect(toPageSpace(1, 1, { ...frame, rotation: 0 })).toEqual([310, 20])
  })

  it('follows the page when the PDF turns it', () => {
    // Turned a quarter clockwise, the bottom left of the page is shown top left.
    expect(toPageSpace(0, 0, { ...frame, rotation: 90 })).toEqual([10, 20])
    expect(toPageSpace(1, 0, { ...frame, rotation: 90 })).toEqual([10, 220])
    expect(toPageSpace(0, 0, { ...frame, rotation: 180 })).toEqual([310, 20])
    expect(toPageSpace(0, 0, { ...frame, rotation: 270 })).toEqual([310, 220])
  })
})

describe('addTextLayer', () => {
  const hello = { text: 'Hello', left: 0.1, top: 0.2, right: 0.5, bottom: 0.3 }

  it('writes each word as invisible text followed by a space', async () => {
    const out = await addTextLayer(await scan(), [{ pageIndex: 0, words: [hello] }])
    const { text, objects } = await content(out)
    expect(text).toContain(hex('Hello '))
    expect(objects).toContain('/ca 0')
  })

  it('leaves pages without words alone and keeps the page count', async () => {
    const out = await addTextLayer(await scan(), [{ pageIndex: 0, words: [] }])
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1)
    expect((await content(out)).text).not.toContain('Tj')
  })

  it('writes Romanian letters too', async () => {
    const { setFontLoader } = await import('./pdfFonts')
    const { readFileSync } = await import('node:fs')
    const dir = new URL('../../node_modules/@fontsource/noto-sans/files/', import.meta.url)
    setFontLoader(async (file) => readFileSync(new URL(`noto-sans-${file}-normal.woff`, dir)))
    try {
      const out = await addTextLayer(await scan(), [{ pageIndex: 0, words: [{ ...hello, text: 'ștefan' }] }])
      expect((await content(out)).text).toContain('Tj')
    } finally {
      setFontLoader(undefined)
    }
  })

  it('skips boxes with no size', async () => {
    const out = await addTextLayer(await scan(), [{ pageIndex: 0, words: [{ ...hello, right: 0.1 }] }])
    expect((await content(out)).text).not.toContain('Tj')
  })
})

describe('unturn', () => {
  it('takes a point of the turned picture back to the page', () => {
    // Turned a quarter clockwise to be read, its top left was the bottom left.
    expect(unturn(0, 0, 90)).toEqual([0, 1])
    expect(unturn(0, 0, 180)).toEqual([1, 1])
    expect(unturn(0, 0, 270)).toEqual([1, 0])
    expect(unturn(0.25, 0.5, 0)).toEqual([0.25, 0.5])
  })
})
