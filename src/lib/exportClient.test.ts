import { PDFDocument } from 'pdf-lib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PageItem, Source } from '../store/types'
import { createExportClient, inProcessTransport, type Transport } from './exportClient'
import type { Request } from './exportProtocol'
import { DEFAULT_OPTIONS } from './stamp'

async function makeSource(id: string, widths: number[]): Promise<Source> {
  const doc = await PDFDocument.create()
  for (const w of widths) doc.addPage([w, 200])
  return { id, name: `${id}.pdf`, kind: 'pdf', bytes: await doc.save(), pageCount: widths.length }
}

const item = (sourceId: string, pageIndex: number): PageItem => ({
  id: `${sourceId}-${pageIndex}`,
  sourceId,
  pageIndex,
  rotation: 0,
})

const widths = async (bytes: Uint8Array) =>
  (await PDFDocument.load(bytes)).getPages().map((p) => p.getWidth())

// The real service behind the real client, with a note of what was sent.
function spied() {
  const sent: Request[] = []
  let closed = 0
  const make = (): Transport => {
    const inner = inProcessTransport()
    return {
      ...inner,
      send: (request, transfer) => {
        sent.push(request)
        inner.send(request, transfer)
      },
      close: () => {
        closed++
      },
    }
  }
  return { sent, make, closed: () => closed }
}

afterEach(() => vi.useRealTimers())

describe('the export client', () => {
  it('builds a PDF from the pages it is given', async () => {
    const a = await makeSource('a', [300, 310, 320])
    const client = createExportClient(spied().make)
    const out = await client.exportPdf([item('a', 2), item('a', 0)], { a })
    expect(await widths(out)).toEqual([320, 300])
  })

  it('sends each source once, however many exports use it', async () => {
    const a = await makeSource('a', [300, 310])
    const b = await makeSource('b', [400])
    const spy = spied()
    const client = createExportClient(spy.make)

    await client.exportPdf([item('a', 0)], { a, b })
    await client.exportPdf([item('a', 1), item('b', 0)], { a, b })
    await client.exportPdf([item('b', 0)], { a, b })

    const sources = spy.sent.filter((r) => r.type === 'source').map((r) => (r as { id: string }).id)
    expect(sources).toEqual(['a', 'b'])
  })

  it('does not send sources the pages never use', async () => {
    const a = await makeSource('a', [300])
    const b = await makeSource('b', [400])
    const spy = spied()
    await createExportClient(spy.make).exportPdf([item('a', 0)], { a, b })
    expect(spy.sent.filter((r) => r.type === 'source')).toHaveLength(1)
  })

  it('leaves the page its own copy of the bytes', async () => {
    const a = await makeSource('a', [300])
    const before = a.bytes.length
    await createExportClient(spied().make).exportPdf([item('a', 0)], { a })
    // Moving the bytes across would have emptied them.
    expect(a.bytes.length).toBe(before)
  })

  it('splits into one file per group and reports progress', async () => {
    const a = await makeSource('a', [300, 310, 320])
    const progress: [number, number][] = []
    const files = await createExportClient(spied().make).exportGroups(
      [[item('a', 0)], [item('a', 1), item('a', 2)]],
      { a },
      (done, total) => progress.push([done, total]),
    )
    expect(await Promise.all(files.map(widths))).toEqual([[300], [310, 320]])
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ])
  })

  it('draws one page of the finished document for a preview', async () => {
    const a = await makeSource('a', [300, 310])
    const out = await createExportClient(spied().make).exportPreview(
      item('a', 1),
      1,
      2,
      { a },
      {
        ...DEFAULT_OPTIONS,
        numbers: { ...DEFAULT_OPTIONS.numbers, enabled: true },
      },
    )
    expect(await widths(out)).toEqual([310])
  })

  it('rejects with the reason when the export fails', async () => {
    const a = await makeSource('a', [300])
    const client = createExportClient(spied().make)
    const bad = {
      ...DEFAULT_OPTIONS,
      watermark: { ...DEFAULT_OPTIONS.watermark, enabled: true, text: 'Подпись' },
    }
    await expect(client.exportPdf([item('a', 0)], { a }, bad)).rejects.toThrow('cannot be drawn')
    // And it still works afterwards.
    expect(await widths(await client.exportPdf([item('a', 0)], { a }))).toEqual([300])
  })

  it('rejects for a page whose source is missing', async () => {
    const client = createExportClient(spied().make)
    await expect(client.exportPdf([item('gone', 0)], {})).rejects.toThrow('Missing source gone')
  })

  it('lets go of the worker when it has been idle, and starts another after', async () => {
    vi.useFakeTimers()
    const a = await makeSource('a', [300])
    const spy = spied()
    const client = createExportClient(spy.make)

    await client.exportPdf([item('a', 0)], { a })
    expect(spy.closed()).toBe(0)
    await vi.advanceTimersByTimeAsync(31_000)
    expect(spy.closed()).toBe(1)

    // A fresh worker knows nothing, so the source goes over again.
    await client.exportPdf([item('a', 0)], { a })
    expect(spy.sent.filter((r) => r.type === 'source')).toHaveLength(2)
  })

  it('fails the waiting export if the worker dies', async () => {
    const a = await makeSource('a', [300])
    let die: () => void = () => {}
    const client = createExportClient(() => ({
      send: () => {},
      onReply: () => {},
      onFail: (listener) => {
        die = listener
      },
      close: () => {},
    }))
    const waiting = client.exportPdf([item('a', 0)], { a })
    // Let the request reach the transport first.
    await new Promise((resolve) => setTimeout(resolve))
    die()
    await expect(waiting).rejects.toThrow('stopped unexpectedly')
  })
})

describe('the other jobs', () => {
  it('zips files', async () => {
    const client = createExportClient(spied().make)
    const zip = await client.zipFiles([{ name: 'a.txt', bytes: new Uint8Array([1, 2, 3]) }])
    // "PK", as every ZIP starts.
    expect([zip[0], zip[1]]).toEqual([0x50, 0x4b])
  })
})
