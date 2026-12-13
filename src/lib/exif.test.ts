import { describe, expect, it } from 'vitest'
import { jpegOrientation } from './exif'

// Builds the start of a JPEG whose only metadata is an EXIF orientation.
function jpegWithOrientation(value: number, little: boolean): Uint8Array {
  const tiff = new DataView(new ArrayBuffer(8 + 2 + 12 + 4))
  tiff.setUint16(0, little ? 0x4949 : 0x4d4d)
  tiff.setUint16(2, 42, little)
  tiff.setUint32(4, 8, little)
  tiff.setUint16(8, 1, little) // one entry
  tiff.setUint16(10, 0x0112, little) // orientation
  tiff.setUint16(12, 3, little) // type SHORT
  tiff.setUint32(14, 1, little) // count
  tiff.setUint16(18, value, little)

  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...new Uint8Array(tiff.buffer)]
  const size = exif.length + 2
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, size >> 8, size & 0xff, ...exif, 0xff, 0xd9])
}

describe('jpegOrientation', () => {
  it.each([1, 3, 6, 8])('reads orientation %i in both byte orders', (value) => {
    expect(jpegOrientation(jpegWithOrientation(value, true))).toBe(value)
    expect(jpegOrientation(jpegWithOrientation(value, false))).toBe(value)
  })

  it('treats a missing tag as upright', () => {
    expect(jpegOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBe(1)
  })

  it('treats a value outside 1 to 8 as upright', () => {
    expect(jpegOrientation(jpegWithOrientation(9, true))).toBe(1)
  })

  it('does not throw on data that is not a JPEG or is cut short', () => {
    expect(jpegOrientation(new Uint8Array([]))).toBe(1)
    expect(jpegOrientation(new Uint8Array([1, 2, 3, 4, 5]))).toBe(1)
    expect(jpegOrientation(jpegWithOrientation(6, true).slice(0, 14))).toBe(1)
  })

  it('skips other segments to find the EXIF one', () => {
    const exif = jpegWithOrientation(6, true).slice(2, -2) // the APP1 segment
    const app0 = [0xff, 0xe0, 0x00, 0x06, 1, 2, 3, 4]
    const bytes = new Uint8Array([0xff, 0xd8, ...app0, ...exif, 0xff, 0xd9])
    expect(jpegOrientation(bytes)).toBe(6)
  })
})
