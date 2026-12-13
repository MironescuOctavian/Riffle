import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { zipFiles } from './zip'

describe('zipFiles', () => {
  it('packs files so they can be read back unchanged', () => {
    const a = new Uint8Array([1, 2, 3])
    const b = new Uint8Array([9, 8, 7, 6])

    const out = unzipSync(zipFiles([
      { name: 'a.pdf', bytes: a },
      { name: 'b.pdf', bytes: b },
    ]))

    expect(Object.keys(out)).toEqual(['a.pdf', 'b.pdf'])
    expect(Array.from(out['a.pdf'])).toEqual([1, 2, 3])
    expect(Array.from(out['b.pdf'])).toEqual([9, 8, 7, 6])
  })

  it('refuses two files with the same name', () => {
    const bytes = new Uint8Array([0])
    expect(() =>
      zipFiles([
        { name: 'x.pdf', bytes },
        { name: 'x.pdf', bytes },
      ]),
    ).toThrow(/Duplicate/)
  })
})
