import type { PageItem, Source, SourceKind } from '../store/types'
import { makeBlankPdf } from './blank'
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

export async function loadFiles(files: File[]): Promise<LoadResult> {
  const result: LoadResult = { sources: [], pages: [], failures: [] }

  for (const file of files) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { source, pages } = await register(file.name, 'pdf', bytes)
      result.sources.push(source)
      result.pages.push(...pages)
    } catch (err) {
      result.failures.push({
        name: file.name,
        reason: isPasswordError(err)
          ? 'It is password protected.'
          : 'It could not be read as a PDF.',
      })
    }
  }

  return result
}

export async function loadBlank(): Promise<{ sources: Source[]; pages: PageItem[] }> {
  const { source, pages } = await register('Blank page', 'blank', await makeBlankPdf())
  return { sources: [source], pages }
}
