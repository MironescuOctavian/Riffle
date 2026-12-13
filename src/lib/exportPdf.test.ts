import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import type { PageItem, Source } from '../store/types'
import { exportPdf, suggestedName } from './exportPdf'

// Each page gets its own width, which lets the tests tell pages apart
// without having to read any text back out of the output.
async function makeSource(id: string, name: string, widths: number[]): Promise<Source> {
  const doc = await PDFDocument.create()
  for (const w of widths) doc.addPage([w, 200])
  return { id, name, bytes: await doc.save(), pageCount: widths.length }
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

describe('suggestedName', () => {
  it('names a single-file edit after the original', async () => {
    const a = await makeSource('a', 'Report.PDF', [100])
    expect(suggestedName([item('a', 0)], { a })).toBe('Report-edited.pdf')
  })

  it('calls a multi-file result merged', async () => {
    const a = await makeSource('a', 'a.pdf', [100])
    const b = await makeSource('b', 'b.pdf', [100])
    expect(suggestedName([item('a', 0), item('b', 0)], { a, b })).toBe('merged.pdf')
  })
})
