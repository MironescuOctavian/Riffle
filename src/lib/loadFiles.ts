import i18n from '../i18n'
import type { PageItem, Source, SourceKind } from '../store/types'
import type { Details, Unlocked } from './decrypt'
import { looksEncrypted } from './encrypted'
import { fileKind } from './fileTypes'
import { closeDocument, isPasswordError, openDocument } from './pdfjs'
import type { Snapshot } from './sessionDb'

/** A PDF that needs a password before it can be read. */
export type LockedFile = { id: string; name: string; bytes: Uint8Array }

export type LoadResult = {
  sources: Source[]
  pages: PageItem[]
  failures: { name: string; reason: string }[]
  locked: LockedFile[]
}

// Opens the bytes in pdf.js (which is what draws the thumbnails) and
// describes every page in them. Throws if the bytes are not a readable PDF.
async function register(name: string, kind: SourceKind, bytes: Uint8Array, decrypted = false) {
  const id = crypto.randomUUID()
  try {
    const doc = await openDocument(id, bytes)
    const source: Source = { id, name, kind, bytes, pageCount: doc.numPages, ...(decrypted && { decrypted }) }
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
  const { imageToPdf } = await import('./exportClient')
  return imageToPdf(image)
}

// Turns a protected PDF into an ordinary one. pdf.js is asked first, since it
// is the one that says whether the password is right, and it also reads the
// title and author, which the decrypting library cannot.
async function unlock(bytes: Uint8Array, password: string): Promise<Unlocked> {
  const id = crypto.randomUUID()
  const details: Details = {}
  try {
    const doc = await openDocument(id, bytes, password)
    const info = (await doc.getMetadata()).info as Record<string, unknown>
    const text = (key: string) => (typeof info[key] === 'string' ? (info[key] as string) : undefined)
    details.title = text('Title')
    details.author = text('Author')
    details.subject = text('Subject')
    details.keywords = text('Keywords')
  } catch (err) {
    return { ok: false, reason: isPasswordError(err) ? 'password' : 'unreadable' }
  } finally {
    closeDocument(id)
  }
  // The decrypting library is only fetched once a protected file turns up.
  const { unlockPdf } = await import('./decrypt')
  return unlockPdf(bytes, password, details)
}

export type UnlockOutcome =
  | { status: 'ok'; sources: Source[]; pages: PageItem[] }
  | { status: 'wrong' }
  | { status: 'failed' }

/** Opens a protected PDF with the password the person typed. */
export async function loadUnlocked(file: LockedFile, password: string): Promise<UnlockOutcome> {
  const opened = await unlock(file.bytes, password)
  if (!opened.ok) return { status: opened.reason === 'password' ? 'wrong' : 'failed' }
  try {
    const { source, pages } = await register(file.name, 'pdf', opened.bytes, true)
    return { status: 'ok', sources: [source], pages }
  } catch {
    return { status: 'failed' }
  }
}

/**
 * Loads PDFs and images. An image becomes a one-page PDF of its own. A PDF
 * that needs a password is not an error: it comes back in `locked`, to be
 * opened once the person has given the password.
 */
export async function loadFiles(files: File[]): Promise<LoadResult> {
  const result: LoadResult = { sources: [], pages: [], failures: [], locked: [] }

  for (const file of files) {
    const isPdf = fileKind(file) === 'pdf'
    try {
      let bytes = isPdf ? new Uint8Array(await file.arrayBuffer()) : await toPdf(file)

      if (isPdf && looksEncrypted(bytes)) {
        // Files that only restrict printing or copying open without a password,
        // but the export could not read them, so they are decrypted here too.
        const opened = await unlock(bytes, '')
        if (!opened.ok && opened.reason === 'password') {
          result.locked.push({ id: crypto.randomUUID(), name: file.name, bytes })
          continue
        }
        if (!opened.ok) throw new Error('The file could not be decrypted')
        bytes = opened.bytes
      }

      const { source, pages } = await register(file.name, isPdf ? 'pdf' : 'image', bytes)
      result.sources.push(source)
      result.pages.push(...pages)
    } catch (err) {
      if (isPdf && isPasswordError(err)) {
        // Not spotted as encrypted from its bytes, but pdf.js wants a password.
        const bytes = new Uint8Array(await file.arrayBuffer())
        result.locked.push({ id: crypto.randomUUID(), name: file.name, bytes })
        continue
      }
      result.failures.push({
        name: file.name,
        reason: isPdf ? i18n.t('problems.unreadablePdf') : i18n.t('problems.unreadableImage'),
      })
    }
  }

  return result
}

/**
 * Opens the files of a saved session again, under the ids the pages know
 * them by. A file that no longer opens is left out along with its pages.
 */
export async function restoreSession(snapshot: Snapshot): Promise<{ sources: Source[]; pages: PageItem[] }> {
  const sources: Source[] = []
  for (const source of snapshot.sources) {
    try {
      const doc = await openDocument(source.id, source.bytes)
      sources.push({ ...source, pageCount: doc.numPages })
    } catch {
      closeDocument(source.id)
    }
  }
  const ids = new Set(sources.map((s) => s.id))
  return { sources, pages: snapshot.pages.filter((p) => ids.has(p.sourceId)) }
}

export async function loadBlank(): Promise<{ sources: Source[]; pages: PageItem[] }> {
  // pdf-lib is only fetched once something needs to write a PDF.
  const { makeBlankPdf } = await import('./blank')
  const { source, pages } = await register('Blank page', 'blank', await makeBlankPdf())
  return { sources: [source], pages }
}
