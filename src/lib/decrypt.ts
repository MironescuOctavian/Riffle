import { PDFDocument } from '@cantoo/pdf-lib'

// pdf.js can open a protected file once it has the password, but pdf-lib,
// which writes our output, cannot read one at all. So a protected file is
// decrypted once, up front, and from then on it is an ordinary source. This
// uses a fork of pdf-lib that can decrypt; it is only fetched when a protected
// file turns up, and the app's own export keeps using the regular pdf-lib.

export type Unlocked =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; reason: 'password' | 'unreadable' }

/** What to carry over into the unlocked file. The caller reads these with pdf.js. */
export type Details = { title?: string; author?: string; subject?: string; keywords?: string }

/**
 * Decrypts `bytes` with `password`. An empty password is the right one for
 * files that only restrict printing or copying, which open without asking.
 */
export async function unlockPdf(
  bytes: Uint8Array,
  password: string,
  details: Details = {},
): Promise<Unlocked> {
  try {
    const source = await PDFDocument.load(bytes, { password })

    // Saving the loaded file would append to it, leaving the protected original
    // inside. Copying the pages into a new document gives a clean one.
    const clean = await PDFDocument.create()
    const pages = await clean.copyPages(source, source.getPageIndices())
    pages.forEach((page) => clean.addPage(page))

    // The fork does not read these back from a protected file, so they come
    // from pdf.js, and are written here for the Document dialog to pick up.
    if (details.title) clean.setTitle(details.title)
    if (details.author) clean.setAuthor(details.author)
    if (details.subject) clean.setSubject(details.subject)
    if (details.keywords) {
      clean.setKeywords(details.keywords.split(/[,;]\s*|\s+/).filter(Boolean))
    }

    return { ok: true, bytes: await clean.save() }
  } catch (err) {
    // The library says "NEEDS PASSWORD" or "Password incorrect".
    const wrongPassword = err instanceof Error && /password/i.test(err.message)
    return { ok: false, reason: wrongPassword ? 'password' : 'unreadable' }
  }
}
