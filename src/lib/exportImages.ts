import type { PageItem } from '../store/types'
import { getOpenDocument } from './pdfjs'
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

  const rotation = (pdfPage.rotate + item.rotation) % 360
  const base = pdfPage.getViewport({ scale: 1, rotation })
  const viewport = pdfPage.getViewport({
    scale: renderScale(base.width, base.height, dpi),
    rotation,
  })

  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)

  // pdf.js paints onto white by default, which is also what JPEG needs.
  //
  // The print intent is deliberate. Display renders are paced with
  // requestAnimationFrame, which browsers pause or slow to about one a
  // second when the tab is in the background, so a long export would stall
  // the moment the user switched tabs. Print renders are not paced that
  // way. It also leaves out annotations that are marked as not printable,
  // which is what you want in an exported image.
  await pdfPage.render({ canvas, viewport, intent: 'print' }).promise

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

export async function exportImages(
  pages: PageItem[],
  format: ImageFormat,
  dpi: Dpi,
  onProgress?: (done: number, total: number) => void,
): Promise<Uint8Array<ArrayBuffer>[]> {
  const images: Uint8Array<ArrayBuffer>[] = []
  for (const page of pages) {
    images.push(await renderPage(page, format, dpi))
    onProgress?.(images.length, pages.length)
    // Let the browser paint between pages so progress can show.
    await yieldToBrowser()
  }
  return images
}
