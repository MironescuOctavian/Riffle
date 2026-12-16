import { PDFDocument, degrees } from 'pdf-lib'
import type { PageItem, Source } from '../store/types'
import { cropBox, isCropped } from './crop'
import { drawMarks } from './marksPdf'
import { createFaces } from './pdfFonts'
import { DEFAULT_OPTIONS, type ExportOptions } from './stamp'
import { applyOptions } from './stampPdf'
import { yieldToBrowser } from './yieldToBrowser'

type Sources = Record<string, Source>

/** One output PDF from the pages in the order given. */
export async function exportPdf(
  pages: PageItem[],
  sources: Sources,
  options: ExportOptions = DEFAULT_OPTIONS,
): Promise<Uint8Array> {
  const [bytes] = await exportGroups([pages], sources, undefined, options)
  return bytes
}

/**
 * One page of the finished document, for previewing page numbers and the
 * watermark. `index` and `total` say where the page sits in the whole
 * document, so that its number is the one it will really get.
 */
export async function exportPreview(
  page: PageItem,
  index: number,
  total: number,
  sources: Sources,
  options: ExportOptions,
): Promise<Uint8Array> {
  const source = sources[page.sourceId]
  if (!source) throw new Error(`Missing source ${page.sourceId}`)
  const load = () => PDFDocument.load(source.bytes)
  return build([page], load, options, { first: index, total })
}

/**
 * One output PDF per group of pages. The source files are parsed once and
 * shared between groups, which matters when a 200 page file is split into
 * 200 parts.
 *
 * Page numbers count within each file, so every part of a split starts again
 * at the first number.
 */
export async function exportGroups(
  groups: PageItem[][],
  sources: Sources,
  onProgress?: (done: number, total: number) => void,
  options: ExportOptions = DEFAULT_OPTIONS,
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
    let file = await build(group, load, options)
    if (options.password) file = await (await import('./protect')).protect(file, options.password)
    results.push(file)
    onProgress?.(results.length, groups.length)
    // Let the browser paint between files so progress can actually show.
    await yieldToBrowser()
  }
  return results
}

/*
 * Pages are copied one source at a time instead of one page at a time:
 * pdf-lib copies the fonts and images a page uses along with it, and
 * doing that per page would store the same font again for every page.
 */
async function build(
  pages: PageItem[],
  load: (id: string) => Promise<PDFDocument>,
  options: ExportOptions,
  where?: { first: number; total: number },
) {
  const out = await PDFDocument.create()
  out.setProducer('Riffle')
  out.setCreator('Riffle')

  const copies = new Map<string, Awaited<ReturnType<typeof out.copyPages>>>()
  const sourceIds = [...new Set(pages.map((p) => p.sourceId))]

  for (const id of sourceIds) {
    const wanted = pages.filter((p) => p.sourceId === id).map((p) => p.pageIndex)
    copies.set(id, await out.copyPages(await load(id), wanted))
  }

  // Fonts are embedded once per file, however many marks use them.
  const faces = createFaces(out)

  for (const item of pages) {
    const page = copies.get(item.sourceId)!.shift()!

    // Marks were made on the page as it came, before it was cropped or
    // turned by us, so note how that looked first.
    const frame = { box: page.getCropBox(), rotation: page.getRotation().angle }
    if (isCropped(item.crop)) {
      const box = cropBox(item.crop, frame.rotation, frame.box)
      page.setCropBox(box.x, box.y, box.width, box.height)
    }
    if (item.rotation !== 0) {
      page.setRotation(degrees((page.getRotation().angle + item.rotation) % 360))
    }
    if (item.marks?.length) {
      await drawMarks(page, item.marks, frame, faces)
    }
    out.addPage(page)
  }

  await applyOptions(out, options, where, faces)
  // Not for the preview, which shows one page and would only be slower.
  if (options.compress !== 'off' && !where) {
    await (await import('./compress')).compressImages(out, options.compress)
  }
  return out.save()
}
