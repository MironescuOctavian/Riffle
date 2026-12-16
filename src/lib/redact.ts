import { PDFDocument } from 'pdf-lib'
import type { PageItem, Source } from '../store/types'
import { isCropped } from './crop'
import { describePage, renderRegion } from './pageView'
import { getOpenDocument } from './pdfjs'

// Pixels per point of the picture a redacted page becomes: 200 dpi, which
// keeps small print readable, but never more than this on the long side.
const SCALE = 200 / 72
const MAX_SIDE = 4000

type Sources = Record<string, Source>

async function canvasBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the page'))), 'image/jpeg', 0.9),
  )
  return new Uint8Array(await blob.arrayBuffer())
}

/** One page, with its crop, turn and marks baked in, as a one-page PDF holding a picture. */
async function flattenPage(item: PageItem): Promise<Uint8Array> {
  const pdfPage = await (await getOpenDocument(item.sourceId)).getPage(item.pageIndex + 1)
  const info = describePage(pdfPage, item)
  const scale = Math.min(SCALE, MAX_SIDE / Math.max(info.cropWidth, info.cropHeight))

  const canvas = document.createElement('canvas')
  await renderRegion(pdfPage, item, scale, canvas, { intent: 'print' }).promise

  const doc = await PDFDocument.create()
  const image = await doc.embedJpg(await canvasBytes(canvas))
  const page = doc.addPage([info.cropWidth, info.cropHeight])
  page.drawImage(image, { x: 0, y: 0, width: info.cropWidth, height: info.cropHeight })
  canvas.width = canvas.height = 0
  return doc.save()
}

const redacted = (p: PageItem) => p.marks?.some((m) => m.kind === 'shape' && m.shape === 'redact') ?? false

/** Whether the page must not go out with its original content. */
export const needsFlattening = (page: PageItem, removeCropped: boolean) =>
  redacted(page) || (removeCropped && isCropped(page.crop))

/**
 * Swaps every page with something to hide for a picture of itself. Text
 * under a black box, or outside a crop, would otherwise still be in the
 * file, ready to be copied out, so these pages must not keep any of their
 * original content. The other pages, and the stored pages themselves, are
 * left alone.
 */
export async function flattenPages(groups: PageItem[][], sources: Sources, removeCropped = false) {
  const extra: Sources = {}
  const flat: PageItem[][] = []

  for (const group of groups) {
    const pages: PageItem[] = []
    for (const item of group) {
      if (!needsFlattening(item, removeCropped)) {
        pages.push(item)
        continue
      }
      const id = `flat-${item.id}`
      const bytes = await flattenPage(item)
      extra[id] = { id, name: sources[item.sourceId]?.name ?? 'page', kind: 'pdf', bytes, pageCount: 1 }
      pages.push({ id: item.id, sourceId: id, pageIndex: 0, rotation: 0 })
    }
    flat.push(pages)
  }
  return { groups: flat, sources: { ...sources, ...extra } }
}
