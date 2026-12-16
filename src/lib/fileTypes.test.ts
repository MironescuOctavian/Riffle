import { describe, expect, it } from 'vitest'
import { fileKind, sortFiles } from './fileTypes'

const file = (name: string, type = '') => new File(['x'], name, { type })

describe('fileKind', () => {
  it('recognises files by type or, failing that, by extension', () => {
    expect(fileKind(file('a.pdf', 'application/pdf'))).toBe('pdf')
    expect(fileKind(file('B.PDF'))).toBe('pdf')
    expect(fileKind(file('x.jpg'))).toBe('jpeg')
    expect(fileKind(file('x', 'image/jpeg'))).toBe('jpeg')
    expect(fileKind(file('x.JPEG'))).toBe('jpeg')
    expect(fileKind(file('x.png'))).toBe('png')
    expect(fileKind(file('x.webp'))).toBe('image')
    expect(fileKind(file('x', 'image/gif'))).toBe('image')
  })

  it('takes drawings and iPhone photos as images', () => {
    expect(fileKind(file('logo.svg', 'image/svg+xml'))).toBe('image')
    expect(fileKind(file('IMG_0001.HEIC'))).toBe('image')
  })

  it('does not accept anything else', () => {
    expect(fileKind(file('notes.txt', 'text/plain'))).toBeNull()
    expect(fileKind(file('noextension'))).toBeNull()
  })
})

describe('sortFiles', () => {
  it('keeps accepted files in their original order and names the rest', () => {
    const { accepted, skipped } = sortFiles([
      file('one.pdf'),
      file('scan.png', 'image/png'),
      file('notes.txt'),
      file('two.pdf'),
    ])
    expect(accepted.map((f) => f.name)).toEqual(['one.pdf', 'scan.png', 'two.pdf'])
    expect(skipped).toEqual(['notes.txt'])
  })

  it('handles an empty drop', () => {
    expect(sortFiles([])).toEqual({ accepted: [], skipped: [] })
  })
})
