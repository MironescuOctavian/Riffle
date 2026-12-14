import { PDFArray, PDFDocument, PDFName, decodePDFRawStream, degrees, type PDFRawStream } from 'pdf-lib'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { PageItem, Source } from '../store/types'
import { exportGroups, exportPdf, exportPreview } from './exportPdf'
import { setFontLoader } from './pdfFonts'
import { DEFAULT_OPTIONS } from './stamp'

// Each page gets its own width, which lets the tests tell pages apart
// without having to read any text back out of the output.
async function makeSource(id: string, name: string, widths: number[]): Promise<Source> {
  const doc = await PDFDocument.create()
  for (const w of widths) doc.addPage([w, 200])
  return { id, name, kind: 'pdf', bytes: await doc.save(), pageCount: widths.length }
}

const item = (
  sourceId: string,
  pageIndex: number,
  rotation: PageItem['rotation'] = 0,
): PageItem => ({ id: `${sourceId}-${pageIndex}`, sourceId, pageIndex, rotation })

async function inspect(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes)
  return doc.getPages().map((p) => ({
    width: p.getWidth(),
    rotation: p.getRotation().angle,
  }))
}

describe('exportPdf', () => {
  it('writes pages in the order given, across sources', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110, 120])
    const b = await makeSource('b', 'b.pdf', [200, 210])

    const out = await exportPdf(
      [item('b', 1), item('a', 0), item('b', 0), item('a', 2)],
      { a, b },
    )

    expect((await inspect(out)).map((p) => p.width)).toEqual([210, 100, 200, 120])
  })

  it('leaves out pages that were removed', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110, 120])
    const out = await exportPdf([item('a', 0), item('a', 2)], { a })
    expect((await inspect(out)).map((p) => p.width)).toEqual([100, 120])
  })

  it('applies rotation on top of what the page already has', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110])
    const out = await exportPdf([item('a', 0, 90), item('a', 1, 270)], { a })
    expect((await inspect(out)).map((p) => p.rotation)).toEqual([90, 270])
  })
})

describe('exportPdf with repeated pages', () => {
  it('writes a page twice when it appears twice', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110])
    const out = await exportPdf(
      [item('a', 0), { ...item('a', 0), id: 'copy' }, item('a', 1, 90)],
      { a },
    )

    expect(await inspect(out)).toEqual([
      { width: 100, rotation: 0 },
      { width: 100, rotation: 0 },
      { width: 110, rotation: 90 },
    ])
  })

  it('rotates each copy on its own', async () => {
    const a = await makeSource('a', 'a.pdf', [100])
    const out = await exportPdf(
      [item('a', 0, 90), { ...item('a', 0, 270), id: 'copy' }],
      { a },
    )
    expect((await inspect(out)).map((p) => p.rotation)).toEqual([90, 270])
  })
})

describe('exportGroups', () => {
  it('writes one file per group, each in its own order', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110, 120, 130])
    const b = await makeSource('b', 'b.pdf', [200, 210])

    const files = await exportGroups(
      [
        [item('a', 2), item('a', 0)],
        [item('b', 1)],
        [item('a', 3), item('b', 0)],
      ],
      { a, b },
    )

    expect(files).toHaveLength(3)
    expect((await inspect(files[0])).map((p) => p.width)).toEqual([120, 100])
    expect((await inspect(files[1])).map((p) => p.width)).toEqual([210])
    expect((await inspect(files[2])).map((p) => p.width)).toEqual([130, 200])
  })

  it('reports progress after each file', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110])
    const seen: [number, number][] = []
    await exportGroups([[item('a', 0)], [item('a', 1)]], { a }, (done, total) =>
      seen.push([done, total]),
    )
    expect(seen).toEqual([
      [1, 2],
      [2, 2],
    ])
  })
})

describe('export options', () => {
  const numbered = {
    ...DEFAULT_OPTIONS,
    numbers: { ...DEFAULT_OPTIONS.numbers, enabled: true, format: 'n-of-total' as const },
  }

  // The width of every page tells which one it is; the page's own
  // content stream tells what was drawn on it.
  async function drawn(bytes: Uint8Array) {
    const doc = await PDFDocument.load(bytes)
    return doc.getPages().map((page) => {
      const entry = doc.context.lookup(page.node.get(PDFName.of('Contents')))
      if (!entry) return ''
      const streams =
        entry instanceof PDFArray ? entry.asArray().map((r) => doc.context.lookup(r)) : [entry]
      return streams
        .map((s) => new TextDecoder('latin1').decode(decodePDFRawStream(s as PDFRawStream).decode()))
        .join('\n')
    })
  }
  const hex = (text: string) =>
    [...text].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join('')

  it('numbers a document through the page list, after reordering', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110, 120])
    const out = await exportPdf([item('a', 2), item('a', 0)], { a }, numbered)

    expect((await inspect(out)).map((p) => p.width)).toEqual([120, 100])
    const pages = await drawn(out)
    expect(pages[0]).toContain(hex('1 / 2'))
    expect(pages[1]).toContain(hex('2 / 2'))
  })

  it('starts the numbering again in every part of a split', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110, 120])
    const files = await exportGroups(
      [[item('a', 0), item('a', 1)], [item('a', 2)]],
      { a },
      undefined,
      numbered,
    )
    expect((await drawn(files[0]))[1]).toContain(hex('2 / 2'))
    expect((await drawn(files[1]))[0]).toContain(hex('1 / 1'))
  })

  it('writes the properties into the file', async () => {
    const a = await makeSource('a', 'a.pdf', [100])
    const out = await exportPdf([item('a', 0)], { a }, {
      ...DEFAULT_OPTIONS,
      properties: { ...DEFAULT_OPTIONS.properties, title: 'Notes', author: 'Octavian' },
    })
    const doc = await PDFDocument.load(out)
    expect(doc.getTitle()).toBe('Notes')
    expect(doc.getAuthor()).toBe('Octavian')
  })

  it('leaves the pages alone when no option is on', async () => {
    const a = await makeSource('a', 'a.pdf', [100])
    const pages = await drawn(await exportPdf([item('a', 0)], { a }))
    expect(pages[0]).not.toContain('Tj')
  })

  it('previews a single page with the number it will really get', async () => {
    const a = await makeSource('a', 'a.pdf', [100, 110, 120, 130])
    const out = await exportPreview(item('a', 2), 2, 4, { a }, numbered)

    expect((await inspect(out)).map((p) => p.width)).toEqual([120])
    expect((await drawn(out))[0]).toContain(hex('3 / 4'))
  })
})

describe('cropping', () => {
  const crop = { left: 0.1, top: 0.25, right: 0.2, bottom: 0.25 }

  it('writes the crop into the page', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0), crop }], { a })
    const box = (await PDFDocument.load(out)).getPage(0).getCropBox()

    expect(box.x).toBeCloseTo(30)
    expect(box.width).toBeCloseTo(210)
    // The pages are 200 tall, and a quarter comes off each of top and bottom.
    expect(box.y).toBeCloseTo(50)
    expect(box.height).toBeCloseTo(100)
  })

  it('leaves uncropped pages with their full box', async () => {
    const a = await makeSource('a', 'a.pdf', [300, 310])
    const out = await exportPdf([{ ...item('a', 0), crop }, item('a', 1)], { a })
    const second = (await PDFDocument.load(out)).getPage(1).getCropBox()
    expect(second.width).toBe(310)
    expect(second.height).toBe(200)
  })

  it('crops each copy of a repeated page on its own', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf(
      [{ ...item('a', 0), id: 'one', crop }, { ...item('a', 0), id: 'two' }],
      { a },
    )
    const pages = (await PDFDocument.load(out)).getPages()
    expect(pages[0].getCropBox().width).toBeCloseTo(210)
    expect(pages[1].getCropBox().width).toBe(300)
  })

  it('reads the crop on a page that the PDF itself turns', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([300, 200]).setRotation(degrees(90))
    const a: Source = { id: 'a', name: 'a.pdf', kind: 'pdf', bytes: await doc.save(), pageCount: 1 }

    // As seen, the page is 200 wide and 300 tall. Cutting 10% off the left
    // of what is seen takes it off the bottom of the page itself.
    const out = await exportPdf([{ ...item('a', 0), crop: { left: 0.1, top: 0, right: 0, bottom: 0 } }], { a })
    const box = (await PDFDocument.load(out)).getPage(0).getCropBox()
    expect(box.y).toBeCloseTo(20)
    expect(box.height).toBeCloseTo(180)
    expect(box.width).toBe(300)
  })

  it('keeps a crop when the page is also turned', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0, 90), crop }], { a })
    const page = (await PDFDocument.load(out)).getPage(0)
    expect(page.getRotation().angle).toBe(90)
    expect(page.getCropBox().width).toBeCloseTo(210)
  })
})

describe('marks', () => {
  const note = {
    id: 'n',
    kind: 'text' as const,
    x: 0.1,
    y: 0.2,
    text: 'Hello\nworld',
    size: 20,
    color: '#d93025',
  }
  const line = {
    id: 'l',
    kind: 'draw' as const,
    points: [[0.1, 0.1], [0.5, 0.1], [0.5, 0.5]] as [number, number][],
    width: 4,
    color: '#1a73e8',
  }

  async function drawnOn(bytes: Uint8Array, index = 0) {
    const doc = await PDFDocument.load(bytes)
    const entry = doc.context.lookup(doc.getPage(index).node.get(PDFName.of('Contents')))
    if (!entry) return ''
    const streams =
      entry instanceof PDFArray ? entry.asArray().map((r) => doc.context.lookup(r)) : [entry]
    return streams
      .map((s) => new TextDecoder('latin1').decode(decodePDFRawStream(s as PDFRawStream).decode()))
      .join('\n')
  }
  const hex = (text: string) =>
    [...text].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join('')

  it('writes text, one line at a time, in its colour', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0), marks: [note] }], { a })
    const content = await drawnOn(out)

    expect(content).toContain(hex('Hello'))
    expect(content).toContain(hex('world'))
    // 0xd9 = 217, so the red channel is 217/255.
    expect(content).toMatch(/0\.85\d* 0\.1\d* 0\.1\d* rg/)
  })

  it('puts the first line where the top of the mark is, measured from the top of the page', async () => {
    // The page is 200 tall. y = 0.2 puts the top 40 down, and the baseline
    // 0.95 * 20 = 19 below that: 200 - 40 - 19 = 141.
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0), marks: [note] }], { a })
    const m = (await drawnOn(out)).match(/1 0 0 1 (\S+) (\S+) Tm/)
    expect(Number(m![1])).toBeCloseTo(30)
    expect(Number(m![2])).toBeCloseTo(141)
  })

  it('draws strokes as a line per segment', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0), marks: [line] }], { a })
    const content = await drawnOn(out)
    expect((content.match(/ l\n/g) ?? []).length).toBe(2)
    expect(content).toContain('4 w')
  })

  it('draws a stroke of one point as a dot', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const dot = { ...line, points: [[0.5, 0.5]] as [number, number][] }
    const out = await exportPdf([{ ...item('a', 0), marks: [dot] }], { a })
    expect(await drawnOn(out)).toContain(' c\n')
  })

  const box = {
    id: 'b',
    kind: 'shape' as const,
    shape: 'box' as const,
    x1: 0.1,
    y1: 0.1,
    x2: 0.5,
    y2: 0.5,
    width: 3,
    color: '#1a73e8',
  }

  it('fills a highlight with a see-through colour', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0), marks: [{ ...box, shape: 'highlight' as const, color: '#ffeb3b' }] }], { a })
    const doc = await PDFDocument.load(out)
    const content = await drawnOn(out)
    // The page is 300 by 200. The box starts 30 across and 200 - 100 = 100 up
    // and is 120 wide and 80 tall.
    expect(content).toContain('1 0 0 1 30 100 cm')
    expect(content).toContain('0 80 l\n120 80 l')
    expect(content).toMatch(/\nf\n/)
    expect(JSON.stringify(doc.context.enumerateIndirectObjects().map(([, o]) => o.toString()))).toContain('/ca 0.35')
  })

  it('covers a redaction with solid black', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0), marks: [{ ...box, shape: 'redact' as const, color: '#000000' }] }], { a })
    const doc = await PDFDocument.load(out)
    const content = await drawnOn(out)
    expect(content).toContain('1 0 0 1 30 100 cm')
    expect(content).toMatch(/\nf\n/)
    expect(JSON.stringify(doc.context.enumerateIndirectObjects().map(([, o]) => o.toString()))).not.toContain('/ca')
  })

  it('outlines a box without filling it', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const content = await drawnOn(await exportPdf([{ ...item('a', 0), marks: [box] }], { a }))
    expect(content).toContain('3 w')
    expect(content).toContain('1 0 0 1 30 100 cm')
    expect(content).toMatch(/\nS\n/)
    expect(content).not.toMatch(/\n(f|B)\n/)
  })

  it('draws an arrow as a shaft and two barbs', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const arrow = { ...box, shape: 'arrow' as const }
    const content = await drawnOn(await exportPdf([{ ...item('a', 0), marks: [arrow] }], { a }))
    expect((content.match(/ l\n/g) ?? []).length).toBe(3)
  })

  it('keeps a box on the same part of a page the PDF itself turns', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const doc = await PDFDocument.load(await a.bytes)
    doc.getPage(0).setRotation(degrees(90))
    const turned = { ...a, bytes: await doc.save() }
    const out = await exportPdf([{ ...item('a', 0), marks: [box] }], { a: turned })
    // Still one upright rectangle, not a skewed path.
    expect((await drawnOn(out)).match(/\nh\n/g)).toHaveLength(1)
  })

  it('keeps marks where they were made when the page is also turned and cropped', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const turned = { ...item('a', 0, 90), crop: { left: 0.1, top: 0, right: 0, bottom: 0 }, marks: [note] }
    const page = (await PDFDocument.load(await exportPdf([turned], { a }))).getPage(0)
    expect(page.getRotation().angle).toBe(90)
    // The marks are written in the page's own coordinates, so they are
    // untouched by our turn: still upright in them.
    const m = (await drawnOn(await exportPdf([turned], { a }))).match(/(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) Tm/)
    expect(Number(m![1])).toBeCloseTo(1)
  })

  it('turns text to match a page that the PDF itself turns', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([300, 200]).setRotation(degrees(90))
    const a: Source = { id: 'a', name: 'a.pdf', kind: 'pdf', bytes: await doc.save(), pageCount: 1 }
    const out = await exportPdf([{ ...item('a', 0), marks: [note] }], { a })
    const m = (await drawnOn(out)).match(/(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) Tm/)
    // Text on a page turned a quarter has to run up the page itself.
    expect(Number(m![1])).toBeCloseTo(0)
    expect(Number(m![2])).toBeCloseTo(1)
  })

  it('refuses text no bundled font can draw', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const bad = { ...note, text: 'Подпись' }
    await expect(exportPdf([{ ...item('a', 0), marks: [bad] }], { a })).rejects.toThrow('П')
  })

  it('draws Romanian text with an embedded font', async () => {
    setFontLoader(async (name) => readFileSync(new URL(`../../node_modules/@fontsource/noto-sans/files/noto-sans-${name}-normal.woff`, import.meta.url)))
    try {
      const a = await makeSource('a', 'a.pdf', [300])
      const ro = { ...note, text: 'Confidențial\nPlătit în întregime' }
      const out = await exportPdf([{ ...item('a', 0), marks: [ro] }], { a })
      const doc = await PDFDocument.load(out)
      const fonts = doc.context
        .enumerateIndirectObjects()
        .filter(([, o]) => /NotoSans/.test(String(o)))
      expect(fonts.length).toBeGreaterThan(0)
    } finally {
      setFontLoader(undefined)
    }
  })

  it('skips blank text without failing', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0), marks: [{ ...note, text: '  ' }] }], { a })
    expect(await drawnOn(out)).not.toContain('Tj')
  })

  it('shares one font between every text mark in the file', async () => {
    const a = await makeSource('a', 'a.pdf', [300, 310])
    const out = await exportPdf(
      [
        { ...item('a', 0), marks: [note] },
        { ...item('a', 1), id: 'second', marks: [note] },
      ],
      { a },
    )
    const doc = await PDFDocument.load(out)
    const fonts = doc.context
      .enumerateIndirectObjects()
      .filter(([, o]) => String(o).includes('/BaseFont /Helvetica'))
    expect(fonts).toHaveLength(1)
  })
})

describe('signatures', () => {
  const sign = {
    id: 's',
    kind: 'sign' as const,
    x: 0.1,
    y: 0.1,
    width: 0.5,
    ratio: 0.5,
    strokes: [[[0, 0], [1, 1]], [[0, 1], [1, 0]]] as [number, number][][],
    ink: 0.02,
    color: '#1a73e8',
  }

  it('writes each stroke of a signature as lines in the page', async () => {
    const a = await makeSource('a', 'a.pdf', [300])
    const out = await exportPdf([{ ...item('a', 0), marks: [sign] }], { a })
    const doc = await PDFDocument.load(out)
    const entry = doc.context.lookup(doc.getPage(0).node.get(PDFName.of('Contents')))
    const streams =
      entry instanceof PDFArray ? entry.asArray().map((r) => doc.context.lookup(r)) : [entry]
    const content = streams
      .map((s) => new TextDecoder('latin1').decode(decodePDFRawStream(s as PDFRawStream).decode()))
      .join('\n')

    expect((content.match(/ l\n/g) ?? []).length).toBe(2)
    // The page is 300 wide, so ink of 0.02 of a box 150 wide is 3 points.
    expect(content).toContain('3 w')
    // Starts at x = 0.1 * 300 = 30 and y = 200 - 0.1 * 200 = 180.
    expect(content).toMatch(/30 180 m/)
  })
})
