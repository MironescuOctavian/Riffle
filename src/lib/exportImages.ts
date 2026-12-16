import type { PageItem, Source } from '../store/types'
import { describePage, renderRegion } from './pageView'
import { closeDocument, getOpenDocument, openDocument } from './pdfjs'
import { watermarkText, type ExportOptions } from './stamp'
import { yieldToBrowser } from './yieldToBrowser'

export type ImageFormat = 'png' | 'jpeg'
export type Dpi = 72 | 150 | 300

// Browsers refuse to make canvases much bigger than this.
const MAX_SIDE = 8000

export const MIME: Record<ImageFormat, string> = { png: 'image/png', jpeg: 'image/jpeg' }
const EXTENSION: Record<ImageFormat, string> = { png: 'png', jpeg: 'jpg' }

/**
 * How much to scale a page, measured in PDF points (1/72 inch), to get the
 * resolution asked for. Very large pages are rendered smaller instead of
 * failing.
 */
export function renderScale(widthPt: number, heightPt: number, dpi: number): number {
  return Math.min(dpi / 72, MAX_SIDE / Math.max(widthPt, heightPt))
}

/**
 * File names numbered by position in the document, padded so they sort
 * correctly: page-01 … page-12.
 */
export function imageFileNames(
  base: string,
  positions: number[],
  totalPages: number,
  format: ImageFormat,
): string[] {
  const width = String(totalPages).length
  return positions.map((n) => `${base}-page-${String(n).padStart(width, '0')}.${EXTENSION[format]}`)
}

async function renderPage(
  item: PageItem,
  format: ImageFormat,
  dpi: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await getOpenDocument(item.sourceId)
  const pdfPage = await doc.getPage(item.pageIndex + 1)

  // Only the part that is kept, so the image matches the cropped page.
  const info = describePage(pdfPage, item)
  const scale = renderScale(info.cropWidth, info.cropHeight, dpi)
  const canvas = document.createElement('canvas')

  // pdf.js paints onto white by default, which is also what JPEG needs.
  //
  // The print intent is deliberate. Display renders are paced with
  // requestAnimationFrame, which browsers pause or slow to about one a
  // second when the tab is in the background, so a long export would stall
  // the moment the user switched tabs. Print renders are not paced that
  // way. It also leaves out annotations that are marked as not printable,
  // which is what you want in an exported image.
  await renderRegion(pdfPage, item, scale, canvas, { intent: 'print' }).promise

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode the image'))),
      MIME[format],
      0.92,
    ),
  )
  // Hand the canvas memory back right away. Hundreds of pages add up.
  canvas.width = 0
  canvas.height = 0
  return new Uint8Array(await blob.arrayBuffer())
}

// Page numbers and the watermark are written by the PDF export, so when they
// are on, the pictures are taken from the finished document rather than from
// the pages as they are now.
async function finishedDocument(all: PageItem[], sources: Record<string, Source>, options: ExportOptions) {
  const { exportPdf } = await import('./exportClient')
  // Without the password, so that it can be drawn, and with its pictures as
  // they are.
  const bytes = await exportPdf(all, sources, { ...options, password: '', compress: 'off', removeCropped: false })
  const id = `images-${crypto.randomUUID()}`
  await openDocument(id, bytes)
  const pages = all.map((page, pageIndex) => ({ id: page.id, sourceId: id, pageIndex, rotation: 0 as const }))
  return { pages, close: () => closeDocument(id) }
}

export type ImageDocument = {
  /** Every page of the document, so that numbers come out as in the PDF. */
  all: PageItem[]
  sources: Record<string, Source>
  options: ExportOptions
}

export async function exportImages(
  pages: PageItem[],
  format: ImageFormat,
  dpi: Dpi,
  onProgress?: (done: number, total: number) => void,
  document?: ImageDocument,
): Promise<Uint8Array<ArrayBuffer>[]> {
  const stamped = document && (document.options.numbers.enabled || watermarkText(document.options) !== '')
  const finished = stamped ? await finishedDocument(document.all, document.sources, document.options) : undefined
  try {
    const wanted = finished
      ? pages.map((page) => finished.pages.find((p) => p.id === page.id)!)
      : pages
    const images: Uint8Array<ArrayBuffer>[] = []
    for (const page of wanted) {
      images.push(await renderPage(page, format, dpi))
      onProgress?.(images.length, wanted.length)
      // Let the browser paint between pages so progress can show.
      await yieldToBrowser()
    }
    return images
  } finally {
    finished?.close()
  }
}
