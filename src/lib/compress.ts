import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef, decodePDFRawStream, type PDFDocument } from 'pdf-lib'

/*
 * Most of the weight of a big PDF is its pictures: scans and photos stored at
 * far more detail than anyone will see. Making a file smaller means shrinking
 * those and saving them as JPEG again. Text and drawings are not touched.
 */

export type Level = 'off' | 'balanced' | 'small'

export const LEVELS: Record<Exclude<Level, 'off'>, { maxSide: number; quality: number }> = {
  // About 200 dpi on an A4 page, then about 140.
  balanced: { maxSide: 2200, quality: 0.72 },
  small: { maxSide: 1600, quality: 0.55 },
}

export type Picture =
  | { kind: 'jpeg'; bytes: Uint8Array; width: number; height: number }
  | { kind: 'pixels'; data: Uint8Array; channels: 1 | 3; width: number; height: number }

export type Smaller = { bytes: Uint8Array; width: number; height: number }

/** Draws a picture no larger than `maxSide` and gives it back as a JPEG. */
export type Recode = (picture: Picture, maxSide: number, quality: number) => Promise<Smaller>

// Too little to gain from anything under this.
const MIN_BYTES = 20_000

const name = (value: string) => PDFName.of(value)

// Only plain grey and colour pictures can be redrawn without their colours
// changing. A JPEG made by the browser is always RGB.
function channelsOf(dict: PDFDict): 1 | 3 | null {
  const space = dict.lookup(name('ColorSpace'))
  if (space === name('DeviceRGB')) return 3
  if (space === name('DeviceGray')) return 1
  if (space instanceof PDFArray && space.lookup(0) === name('ICCBased')) {
    const profile = space.lookup(1)
    const n = profile instanceof PDFRawStream ? profile.dict.lookup(name('N')) : undefined
    if (n instanceof PDFNumber && (n.asNumber() === 1 || n.asNumber() === 3)) return n.asNumber() as 1 | 3
  }
  return null
}

function read(stream: PDFRawStream): Picture | null {
  const { dict } = stream
  const number = (key: string) => {
    const value = dict.lookup(name(key))
    return value instanceof PDFNumber ? value.asNumber() : 0
  }
  const width = number('Width')
  const height = number('Height')
  const channels = channelsOf(dict)
  if (!width || !height || !channels || number('BitsPerComponent') !== 8) return null
  // These change what the stored values mean.
  if (dict.has(name('Decode')) || dict.has(name('Mask')) || dict.has(name('DecodeParms'))) return null

  let filter = dict.lookup(name('Filter'))
  if (filter instanceof PDFArray && filter.size() === 1) filter = filter.lookup(0)

  if (filter === name('DCTDecode')) return { kind: 'jpeg', bytes: stream.contents, width, height }
  if (filter === name('FlateDecode')) {
    const data = decodePDFRawStream(stream).decode()
    if (data.length < width * height * channels) return null
    return { kind: 'pixels', data, channels, width, height }
  }
  return null
}

/** Shrinks the pictures in `doc` in place. One that would not get smaller is left. */
export async function compressImages(doc: PDFDocument, level: Exclude<Level, 'off'>, recode: Recode = redraw) {
  const { maxSide, quality } = LEVELS[level]
  const objects = doc.context.enumerateIndirectObjects()

  const images: [PDFRef, PDFRawStream][] = []
  // Transparency is stored as a picture too, and must stay exact.
  const masks = new Set<string>()
  for (const [ref, object] of objects) {
    if (!(object instanceof PDFRawStream) || object.dict.lookup(name('Subtype')) !== name('Image')) continue
    images.push([ref, object])
    for (const key of ['SMask', 'Mask']) {
      const mask = object.dict.get(name(key))
      if (mask instanceof PDFRef) masks.add(mask.toString())
    }
  }

  for (const [ref, stream] of images) {
    if (masks.has(ref.toString()) || stream.contents.length < MIN_BYTES) continue
    try {
      const picture = read(stream)
      if (!picture) continue
      const smaller = await recode(picture, maxSide, quality)
      // Not worth losing detail for a few percent.
      if (smaller.bytes.length > stream.contents.length * 0.9) continue

      const dict = stream.dict.clone(doc.context)
      dict.set(name('Filter'), name('DCTDecode'))
      dict.set(name('ColorSpace'), name('DeviceRGB'))
      dict.set(name('Width'), PDFNumber.of(smaller.width))
      dict.set(name('Height'), PDFNumber.of(smaller.height))
      dict.set(name('Length'), PDFNumber.of(smaller.bytes.length))
      doc.context.assign(ref, PDFRawStream.of(dict, smaller.bytes))
    } catch (err) {
      // A picture the browser cannot read stays as it was.
      console.warn('Could not compress an image', err)
    }
  }
}

// The real thing, which runs in the export worker (and on the page where there
// are no workers, so it asks for whichever canvas is there).
async function redraw(picture: Picture, maxSide: number, quality: number): Promise<Smaller> {
  const scale = Math.min(1, maxSide / Math.max(picture.width, picture.height))
  const width = Math.max(1, Math.round(picture.width * scale))
  const height = Math.max(1, Math.round(picture.height * scale))

  let source: ImageBitmap
  if (picture.kind === 'jpeg') {
    const blob = new Blob([picture.bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })
    // The page places the picture as stored, so any camera orientation in it
    // must not be applied here either.
    source = await createImageBitmap(blob, { imageOrientation: 'none' })
  } else {
    const rgba = new Uint8ClampedArray(picture.width * picture.height * 4).fill(255)
    const { data, channels } = picture
    for (let i = 0, from = 0; i < rgba.length; i += 4, from += channels) {
      rgba[i] = data[from]
      rgba[i + 1] = data[from + (channels === 3 ? 1 : 0)]
      rgba[i + 2] = data[from + (channels === 3 ? 2 : 0)]
    }
    source = await createImageBitmap(new ImageData(rgba, picture.width, picture.height))
  }

  try {
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not get a 2D canvas')
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, width, height)
    const out = await canvas.convertToBlob({ type: 'image/jpeg', quality })
    return { bytes: new Uint8Array(await out.arrayBuffer()), width, height }
  } finally {
    source.close()
  }
}
