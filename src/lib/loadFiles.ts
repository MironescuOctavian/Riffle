import type { PageItem, Source } from '../store/types'
import { closeDocument, isPasswordError, openDocument } from './pdfjs'

export type LoadResult = {
  sources: Source[]
  pages: PageItem[]
  failures: { name: string; reason: string }[]
}

export async function loadFiles(files: File[]): Promise<LoadResult> {
  const result: LoadResult = { sources: [], pages: [], failures: [] }

  for (const file of files) {
    const id = crypto.randomUUID()
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const doc = await openDocument(id, bytes)

      result.sources.push({ id, name: file.name, kind: 'pdf', bytes, pageCount: doc.numPages })
      for (let i = 0; i < doc.numPages; i++) {
        result.pages.push({
          id: crypto.randomUUID(),
          sourceId: id,
          pageIndex: i,
          rotation: 0,
        })
      }
    } catch (err) {
      closeDocument(id)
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
