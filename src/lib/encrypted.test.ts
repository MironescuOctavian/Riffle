import { PDFDocument } from 'pdf-lib'
import { PDFDocument as Writer } from '@cantoo/pdf-lib'
import { describe, expect, it } from 'vitest'
import { looksEncrypted } from './encrypted'

async function plain(pages = 2) {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) doc.addPage([200, 200])
  return doc.save()
}

async function protect(userPassword: string, ownerPassword = 'owner') {
  const doc = await Writer.create()
  doc.addPage([200, 200])
  doc.encrypt({ userPassword, ownerPassword, permissions: { printing: 'highResolution' } })
  return doc.save()
}

describe('looksEncrypted', () => {
  it('is false for an ordinary file', async () => {
    expect(looksEncrypted(await plain())).toBe(false)
  })

  it('is true when a password is needed to open it', async () => {
    expect(looksEncrypted(await protect('open-sesame'))).toBe(true)
  })

  it('is true for a file that only restricts what you can do', async () => {
    expect(looksEncrypted(await protect(''))).toBe(true)
  })

  it('finds the marker even when a large file pushes it far from the start', async () => {
    const locked = await protect('pw')
    const padded = new Uint8Array(locked.length + 300_000)
    // Header and body first, then padding, with the trailer last.
    padded.set(locked.subarray(0, locked.length - 600), 0)
    padded.set(locked.subarray(locked.length - 600), padded.length - 600)
    expect(looksEncrypted(padded)).toBe(true)
  })

  it('is false for text that is not a PDF', () => {
    expect(looksEncrypted(new TextEncoder().encode('hello'))).toBe(false)
    expect(looksEncrypted(new Uint8Array(0))).toBe(false)
  })
})
