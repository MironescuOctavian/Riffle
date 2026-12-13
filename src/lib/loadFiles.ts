import type { PageItem, Source, SourceKind } from '../store/types'
import { fileKind } from './fileTypes'
import { closeDocument, isPasswordError, openDocument } from './pdfjs'

export type LoadResult = {
  sources: Source[]
  pages: PageItem[]
  failures: { name: string; reason: string }[]
}

// Opens the bytes in pdf.js (which is what draws the thumbnails) and
// describes every page in them. Throws if the bytes are not a readable PDF.
async function register(name: string, kind: SourceKind, bytes: Uint8Array) {
  const id = crypto.randomUUID()
  try {
    const doc = await openDocument(id, bytes)
    const source: Source = { id, name, kind, bytes, pageCount: doc.numPages }
    const pages: PageItem[] = Array.from({ length: doc.numPages }, (_, pageIndex) => ({
      id: crypto.randomUUID(),
      sourceId: id,
      pageIndex,
      rotation: 0,
    }))
    return { source, pages }
  } catch (err) {
    closeDocument(id)
    throw err
  }
}

async function toPdf(image: File) {
  const { imageToPdf } = await import('./imagePdf')
  return imageToPdf(image)
}

/** Loads PDFs and images. An image becomes a one-page PDF of its own. */
export async function loadFiles(files: File[]): Promise<LoadResult> {
  const result: LoadResult = { sources: [], pages: [], failures: [] }

  for (const file of files) {
    const isPdf = fileKind(file) === 'pdf'
    try {
      const bytes = isPdf ? new Uint8Array(await file.arrayBuffer()) : await toPdf(file)
      const { source, pages } = await register(file.name, isPdf ? 'pdf' : 'image', bytes)
      result.sources.push(source)
      result.pages.push(...pages)
    } catch (err) {
      result.failures.push({
        name: file.name,
        reason: isPasswordError(err)
          ? 'It is password protected.'
          : isPdf
            ? 'It could not be read as a PDF.'
            : 'It could not be read as an image.',
      })
    }
  }

  return result
}

export async function loadBlank(): Promise<{ sources: Source[]; pages: PageItem[] }> {
  // pdf-lib is only fetched once something needs to write a PDF.
  const { makeBlankPdf } = await import('./blank')
  const { source, pages } = await register('Blank page', 'blank', await makeBlankPdf())
  return { sources: [source], pages }
}
