import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib'
import { describe, expect, it, vi } from 'vitest'
import { LEVELS, compressImages, type Recode } from './compress'

// Noise, so that it stays big however it is stored.
function noise(length: number) {
  const data = new Uint8Array(length)
  let seed = 1
  for (let i = 0; i < length; i++) data[i] = (seed = (seed * 48271) % 2147483647) & 255
  return data
}

function withImage(extra: Record<string, string | number> = {}) {
  return PDFDocument.create().then((doc) => {
    const data = noise(200 * 200 * 3)
    const stream = doc.context.flateStream(data, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 200,
      Height: 200,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      ...extra,
    })
    const ref = doc.context.register(stream)
    // flateStream gives a stream that has not been written yet.
    const raw = PDFRawStream.of(stream.dict, stream.getContents())
    doc.context.assign(ref, raw)
    return { doc, ref }
  })
}

const tiny: Recode = async () => ({ bytes: new Uint8Array(100), width: 50, height: 50 })

describe('compressImages', () => {
  it('replaces a picture with the smaller JPEG', async () => {
    const { doc, ref } = await withImage()
    const recode = vi.fn(tiny)
    await compressImages(doc, 'balanced', recode)

    expect(recode).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'pixels', channels: 3, width: 200 }),
      LEVELS.balanced.maxSide,
      LEVELS.balanced.quality,
    )
    const out = doc.context.lookup(ref) as PDFRawStream
    expect(out.dict.get(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'))
    expect(out.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber()).toBe(50)
    expect(out.contents.length).toBe(100)
  })

  it('keeps the original when the new one is no smaller', async () => {
    const { doc, ref } = await withImage()
    const before = doc.context.lookup(ref)
    await compressImages(doc, 'small', async (p) => ({
      bytes: new Uint8Array(500_000),
      width: p.width,
      height: p.height,
    }))
    expect(doc.context.lookup(ref)).toBe(before)
  })

  it('leaves alone colours it cannot redraw faithfully', async () => {
    const { doc } = await withImage({ ColorSpace: 'DeviceCMYK' })
    const recode = vi.fn(tiny)
    await compressImages(doc, 'small', recode)
    expect(recode).not.toHaveBeenCalled()
  })

  it('does not touch a transparency mask', async () => {
    const { doc, ref } = await withImage({ ColorSpace: 'DeviceGray' })
    const owner = doc.context.flateStream(new Uint8Array(4), { Type: 'XObject', Subtype: 'Image', SMask: ref })
    doc.context.register(PDFRawStream.of(owner.dict, owner.getContents()))
    const recode = vi.fn(tiny)
    await compressImages(doc, 'small', recode)
    expect(recode).not.toHaveBeenCalled()
  })
})
