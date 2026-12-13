import { PDFDocument, degrees } from 'pdf-lib'
import type { PageItem, Source } from '../store/types'

type Sources = Record<string, Source>

/** One output PDF from the pages in the order given. */
export async function exportPdf(pages: PageItem[], sources: Sources): Promise<Uint8Array> {
  const [bytes] = await exportGroups([pages], sources)
  return bytes
}

/**
 * One output PDF per group of pages. The source files are parsed once and
 * shared between groups, which matters when a 200 page file is split into
 * 200 parts.
 */
export async function exportGroups(
  groups: PageItem[][],
  sources: Sources,
  onProgress?: (done: number, total: number) => void,
): Promise<Uint8Array[]> {
  const loaded = new Map<string, Promise<PDFDocument>>()
  const load = (id: string) => {
    const source = sources[id]
    if (!source) throw new Error(`Missing source ${id}`)
    if (!loaded.has(id)) loaded.set(id, PDFDocument.load(source.bytes))
    return loaded.get(id)!
  }

  const results: Uint8Array[] = []
  for (const group of groups) {
    results.push(await build(group, load))
    onProgress?.(results.length, groups.length)
    // Let the browser paint between files so progress can actually show.
    await new Promise((resolve) => setTimeout(resolve))
  }
  return results
}

/*
 * Pages are copied one source at a time instead of one page at a time:
 * pdf-lib copies the fonts and images a page uses along with it, and
 * doing that per page would store the same font again for every page.
 */
async function build(pages: PageItem[], load: (id: string) => Promise<PDFDocument>) {
  const out = await PDFDocument.create()
  out.setProducer('riffle')
  out.setCreator('riffle')

  const copies = new Map<string, Awaited<ReturnType<typeof out.copyPages>>>()
  const sourceIds = [...new Set(pages.map((p) => p.sourceId))]

  for (const id of sourceIds) {
    const wanted = pages.filter((p) => p.sourceId === id).map((p) => p.pageIndex)
    copies.set(id, await out.copyPages(await load(id), wanted))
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

// What to call the output: the original name for a single file, "merged"
// when several files went in.
export function baseName(pages: PageItem[], sources: Sources) {
  const ids = new Set(pages.map((p) => p.sourceId))
  if (ids.size === 1) {
    const [id] = ids
    return sources[id].name.replace(/\.pdf$/i, '')
  }
  return 'merged'
}

export function suggestedName(pages: PageItem[], sources: Sources) {
  const single = new Set(pages.map((p) => p.sourceId)).size === 1
  const base = baseName(pages, sources)
  return single ? `${base}-edited.pdf` : `${base}.pdf`
}
