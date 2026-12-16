import type { PageItem, Source } from '../store/types'
import { isCropped } from './crop'
import type { Request, Response } from './exportProtocol'
import { isHeic, isSvg } from './fileTypes'
import { DEFAULT_OPTIONS, type ExportOptions } from './stamp'
import type { NamedFile } from './zip'

type Sources = Record<string, Source>

/** A way to reach the code that builds PDFs. */
export type Transport = {
  send(request: Request, transfer?: Transferable[]): void
  onReply(listener: (response: Response) => void): void
  // Called if the other side dies, so waiting requests do not hang.
  onFail(listener: () => void): void
  close(): void
}

// A worker that sits unused gives its copies of the source files back.
const IDLE_MS = 30_000

type Pending = {
  resolve: (files: Uint8Array[]) => void
  reject: (error: Error) => void
  onProgress?: (done: number, total: number) => void
}

// Pages with a redaction, and cropped ones if asked, go over as pictures, made
// here because only the page can draw them. The code loads only when needed.
async function withHiddenContentFlattened(groups: PageItem[][], sources: Sources, removeCropped: boolean) {
  const hidden = (p: PageItem) =>
    p.marks?.some((m) => m.kind === 'shape' && m.shape === 'redact') || (removeCropped && isCropped(p.crop))
  if (!groups.some((g) => g.some(hidden))) return { groups, sources }
  return (await import('./redact')).flattenPages(groups, sources, removeCropped)
}

export function createExportClient(makeTransport: () => Transport) {
  let transport: Transport | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  // The sources the current transport already has, by the bytes that were sent,
  // so a file that changed (OCR adds text to it) goes over again.
  const sent = new Map<string, Uint8Array>()
  const pending = new Map<number, Pending>()
  let nextId = 1

  function reset() {
    transport?.close()
    transport = undefined
    sent.clear()
  }

  function reply(response: Response) {
    const job = pending.get(response.requestId)
    if (!job) return
    if (response.kind === 'progress') {
      job.onProgress?.(response.done, response.total)
      return
    }
    pending.delete(response.requestId)
    if (response.kind === 'done') job.resolve(response.files)
    else job.reject(new Error(response.message))
    if (pending.size === 0) {
      clearTimeout(idle)
      idle = setTimeout(reset, IDLE_MS)
    }
  }

  function fail() {
    const jobs = [...pending.values()]
    pending.clear()
    reset()
    for (const job of jobs) job.reject(new Error('The export stopped unexpectedly.'))
  }

  function connect() {
    if (!transport) {
      transport = makeTransport()
      transport.onReply(reply)
      transport.onFail(fail)
    }
    clearTimeout(idle)
    return transport
  }

  function ask(
    sources: Sources,
    pages: PageItem[],
    make: (requestId: number) => Request,
    onProgress?: (done: number, total: number) => void,
    transfer?: Transferable[],
  ): Promise<Uint8Array[]> {
    const ids = [...new Set(pages.map((page) => page.sourceId))]
    for (const id of ids) if (!sources[id]) return Promise.reject(new Error(`Missing source ${id}`))

    const link = connect()
    // Each source goes over once. The copy is what moves, so the page keeps
    // its own bytes for pdf.js and for later exports.
    for (const id of ids) {
      if (sent.get(id) === sources[id].bytes) continue
      const bytes = sources[id].bytes.slice()
      link.send({ type: 'source', id, bytes }, [bytes.buffer])
      sent.set(id, sources[id].bytes)
    }

    return new Promise((resolve, reject) => {
      const requestId = nextId++
      pending.set(requestId, { resolve, reject, onProgress })
      link.send(make(requestId), transfer)
    })
  }

  return {
    /** A ZIP of the files. Their bytes are handed over, not copied. */
    async zipFiles(files: NamedFile[]): Promise<Uint8Array<ArrayBuffer>> {
      const transfer = files.map((f) => f.bytes.buffer)
      const [zip] = await ask({}, [], (requestId) => ({ type: 'zip', requestId, files }), undefined, transfer)
      return zip as Uint8Array<ArrayBuffer>
    },

    /** A one-page PDF holding the image. */
    async imageToPdf(file: File): Promise<Uint8Array> {
      // Drawings and iPhone photos can only be read on the page, as can
      // anything where a worker has no canvas to draw on.
      if (isSvg(file) || isHeic(file) || typeof OffscreenCanvas === 'undefined') {
        const [{ imageToPdf }, { decodeOnPage }] = await Promise.all([
          import('./imagePdf'),
          import('./imageDecoders'),
        ])
        return imageToPdf(file, decodeOnPage)
      }
      const [pdf] = await ask({}, [], (requestId) => ({ type: 'image', requestId, file }))
      return pdf
    },

    /** One output PDF from the pages in the order given. */
    async exportPdf(
      pages: PageItem[],
      sources: Sources,
      options: ExportOptions = DEFAULT_OPTIONS,
    ): Promise<Uint8Array> {
      const [file] = await this.exportGroups([pages], sources, undefined, options)
      return file
    },

    /** One output PDF per group of pages. */
    async exportGroups(
      groups: PageItem[][],
      sources: Sources,
      onProgress?: (done: number, total: number) => void,
      options: ExportOptions = DEFAULT_OPTIONS,
    ): Promise<Uint8Array[]> {
      const ready = await withHiddenContentFlattened(groups, sources, options.removeCropped)
      return ask(
        ready.sources,
        ready.groups.flat(),
        (requestId) => ({ type: 'groups', requestId, groups: ready.groups, options }),
        onProgress,
      )
    },

    /** One page of the finished document, for previewing page numbers and the watermark. */
    async exportPreview(
      page: PageItem,
      index: number,
      total: number,
      sources: Sources,
      options: ExportOptions,
    ): Promise<Uint8Array> {
      // The preview looks the same either way, so cropped pages are left as they are.
      const ready = await withHiddenContentFlattened([[page]], sources, false)
      const [file] = await ask(ready.sources, ready.groups[0], (requestId) => ({
        type: 'preview',
        requestId,
        page: ready.groups[0][0],
        index,
        total,
        options,
      }))
      return file
    },
  }
}

// The real thing: a worker. Where there are no workers, the same code runs on
// this thread, which is slower for big files but gives the same results.
function defaultTransport(): Transport {
  if (typeof Worker === 'undefined') return inProcessTransport()

  const worker = new Worker(new URL('../workers/export.worker.ts', import.meta.url), {
    type: 'module',
  })
  return {
    send: (request, transfer) => worker.postMessage(request, transfer ?? []),
    onReply: (listener) => worker.addEventListener('message', (e) => listener(e.data as Response)),
    onFail: (listener) => {
      worker.addEventListener('error', listener)
      worker.addEventListener('messageerror', listener)
    },
    close: () => worker.terminate(),
  }
}

/** Runs the export code on this thread. Also what the tests use. */
export function inProcessTransport(): Transport {
  let listener: (response: Response) => void = () => {}
  const service = import('./exportService').then((m) =>
    m.createExportService((response) => listener(response)),
  )
  return {
    send: (request) => void service.then((handle) => handle(request)),
    onReply: (l) => {
      listener = l
    },
    onFail: () => {},
    close: () => {},
  }
}

const client = createExportClient(defaultTransport)

export const exportPdf = client.exportPdf.bind(client)
export const exportGroups = client.exportGroups.bind(client)
export const exportPreview = client.exportPreview.bind(client)
export const zipFiles = client.zipFiles.bind(client)
export const imageToPdf = client.imageToPdf.bind(client)
