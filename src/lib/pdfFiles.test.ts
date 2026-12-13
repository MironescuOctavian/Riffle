import { describe, expect, it } from 'vitest'
import { splitPdfs } from './pdfFiles'

const file = (name: string, type = '') => new File(['x'], name, { type })

describe('splitPdfs', () => {
  it('recognises PDFs by type or by extension', () => {
    const { pdfs, skipped } = splitPdfs([
      file('a.pdf', 'application/pdf'),
      file('B.PDF'),
      file('c.pdf'),
    ])
    expect(pdfs.map((f) => f.name)).toEqual(['a.pdf', 'B.PDF', 'c.pdf'])
    expect(skipped).toEqual([])
  })

  it('sets everything else aside by name', () => {
    const { pdfs, skipped } = splitPdfs([file('a.pdf'), file('photo.png', 'image/png'), file('notes.txt')])
    expect(pdfs).toHaveLength(1)
    expect(skipped).toEqual(['photo.png', 'notes.txt'])
  })

  it('handles an empty drop', () => {
    expect(splitPdfs([])).toEqual({ pdfs: [], skipped: [] })
  })
})
