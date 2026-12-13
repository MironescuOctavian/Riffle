import { PDFDocument as Writer } from '@cantoo/pdf-lib'
import {
  PDFArray,
  PDFDocument,
  PDFName,
  decodePDFRawStream,
  type PDFRawStream,
} from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { unlockPdf } from './decrypt'
import { looksEncrypted } from './encrypted'

async function protect(userPassword: string, ownerPassword = 'owner') {
  const doc = await Writer.create()
  doc.addPage([300, 200]).drawText('secret words', { x: 20, y: 100 })
  doc.addPage([310, 200])
  doc.encrypt({
    userPassword,
    ownerPassword,
    permissions: { printing: false, modifying: false, copying: false },
  })
  return doc.save()
}

// What the first page draws, read with the regular pdf-lib.
async function drawnOn(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes)
  const entry = doc.context.lookup(doc.getPage(0).node.get(PDFName.of('Contents')))
  const streams =
    entry instanceof PDFArray ? entry.asArray().map((r) => doc.context.lookup(r)) : [entry]
  return streams
    .map((s) => new TextDecoder('latin1').decode(decodePDFRawStream(s as PDFRawStream).decode()))
    .join('\n')
}

const hex = (text: string) =>
  [...text].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join('')

describe('unlockPdf', () => {
  it('opens a file with the right password into one the app can read', async () => {
    const locked = await protect('open-sesame')
    const result = await unlockPdf(locked, 'open-sesame')
    if (!result.ok) throw new Error('should have opened')

    // No longer protected, so the regular pdf-lib can load it...
    expect(looksEncrypted(result.bytes)).toBe(false)
    const doc = await PDFDocument.load(result.bytes)
    expect(doc.getPages().map((p) => p.getWidth())).toEqual([300, 310])
    // ...and the page content is readable, not scrambled.
    expect(await drawnOn(result.bytes)).toContain(hex('secret words'))
  })

  it('says the password is wrong when it is', async () => {
    const locked = await protect('open-sesame')
    expect(await unlockPdf(locked, 'nope')).toEqual({ ok: false, reason: 'password' })
  })

  it('says a password is needed when none is given', async () => {
    const locked = await protect('open-sesame')
    expect(await unlockPdf(locked, '')).toEqual({ ok: false, reason: 'password' })
  })

  it('opens a file that only restricts what you can do, with no password', async () => {
    const restricted = await protect('')
    const result = await unlockPdf(restricted, '')
    if (!result.ok) throw new Error('should have opened')
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(2)
    expect(await drawnOn(result.bytes)).toContain(hex('secret words'))
  })

  it('does not call damaged files a password problem', async () => {
    expect(await unlockPdf(new TextEncoder().encode('not a pdf'), '')).toEqual({
      ok: false,
      reason: 'unreadable',
    })
  })
})

describe('unlockPdf, details', () => {
  it('writes the details it is given into the unlocked file', async () => {
    const result = await unlockPdf(await protect('pw'), 'pw', {
      title: 'Lease',
      author: 'Dana',
      keywords: 'rent, 2026',
    })
    if (!result.ok) throw new Error('should have opened')
    const out = await PDFDocument.load(result.bytes)
    expect(out.getTitle()).toBe('Lease')
    expect(out.getAuthor()).toBe('Dana')
    expect(out.getKeywords()).toBe('rent 2026')
  })

  it('leaves no copy of the protected original inside', async () => {
    const result = await unlockPdf(await protect('pw'), 'pw')
    if (!result.ok) throw new Error('should have opened')
    expect(looksEncrypted(result.bytes)).toBe(false)
  })
})
