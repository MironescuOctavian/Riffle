import { PDFArray, PDFDocument, PDFName, decodePDFRawStream, degrees, type PDFRawStream } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import type { PageItem, Source } from '../store/types'
import { exportGroups, exportPdf, exportPreview } from './exportPdf'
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
