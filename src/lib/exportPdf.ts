import { PDFDocument, degrees } from 'pdf-lib'
import type { PageItem, Source } from '../store/types'

/**
 * Builds one PDF from the pages in their current order.
 *
 * Pages are copied one source at a time instead of one page at a time:
 * pdf-lib copies the fonts and images a page uses along with it, and
 * doing that per page would store the same font again for every page.
 */
export async function exportPdf(
  pages: PageItem[],
  sources: Record<string, Source>,
): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  out.setProducer('riffle')
  out.setCreator('riffle')

  const copies = new Map<string, Awaited<ReturnType<typeof out.copyPages>>>()
  const sourceIds = [...new Set(pages.map((p) => p.sourceId))]

  for (const id of sourceIds) {
    const source = sources[id]
    if (!source) throw new Error(`Missing source ${id}`)
    const doc = await PDFDocument.load(source.bytes)
    const wanted = pages.filter((p) => p.sourceId === id).map((p) => p.pageIndex)
    copies.set(id, await out.copyPages(doc, wanted))
  }

  for (const item of pages) {
    const page = copies.get(item.sourceId)!.shift()!
    if (item.rotation !== 0) {
      page.setRotation(degrees((page.getRotation().angle + item.rotation) % 360))
    }
    out.addPage(page)
  }

  return out.save()
}

export function suggestedName(pages: PageItem[], sources: Record<string, Source>) {
  const ids = new Set(pages.map((p) => p.sourceId))
  if (ids.size === 1) {
    const [id] = ids
    return sources[id].name.replace(/\.pdf$/i, '') + '-edited.pdf'
  }
  return 'merged.pdf'
}
