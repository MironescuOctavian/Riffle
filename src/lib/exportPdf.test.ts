import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import type { PageItem, Source } from '../store/types'
import { exportGroups, exportPdf } from './exportPdf'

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
