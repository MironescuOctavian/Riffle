import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { unlockPdf } from './decrypt'
import { looksEncrypted } from './encrypted'
import { exportPdf, exportPreview } from './exportPdf'
import { DEFAULT_OPTIONS } from './stamp'

async function source() {
  const doc = await PDFDocument.create()
  doc.addPage([300, 200])
  const bytes = await doc.save()
  return { a: { id: 'a', name: 'a.pdf', kind: 'pdf' as const, bytes, pageCount: 1 } }
}

const page = { id: '1', sourceId: 'a', pageIndex: 0, rotation: 0 as const }
const options = { ...DEFAULT_OPTIONS, password: 'parolă 123' }

describe('a password on the output', () => {
  it('is needed to open the file', async () => {
    const out = await exportPdf([page], await source(), options)
    expect(looksEncrypted(out)).toBe(true)
    expect((await unlockPdf(out, 'wrong')).ok).toBe(false)

    const opened = await unlockPdf(out, 'parolă 123')
    expect(opened.ok).toBe(true)
  })

  it('is left off the preview, which has to be drawn', async () => {
    const out = await exportPreview(page, 0, 1, await source(), options)
    expect(looksEncrypted(out)).toBe(false)
  })
})
