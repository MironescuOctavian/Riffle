import { PDFDocument, type PDFImage } from 'pdf-lib'
import { A4 } from './blank'
import { jpegOrientation } from './exif'
import { fileKind, isHeic, isSvg } from './fileTypes'

const MARGIN = 24

/**
 * Where an image goes on its page: an A4 page turned to match the image,
 * with the image centred and shrunk to fit inside a margin. Small images
 * are left at their natural size rather than blown up.
 */
export function fitImage(width: number, height: number) {
  const page =
    width > height
      ? { width: A4.height, height: A4.width }
      : { width: A4.width, height: A4.height }

  const scale = Math.min(
    (page.width - 2 * MARGIN) / width,
    (page.height - 2 * MARGIN) / height,
    1,
  )
  const w = width * scale
  const h = height * scale
  return { page, x: (page.width - w) / 2, y: (page.height - h) / 2, width: w, height: h }
}

// A drawing has no pixels of its own, so it is rasterised well above the size
// it will be shown at, about 220 dpi on the page.
const SVG_DETAIL = 3

export type Decoded = {
  draw: (context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, width: number, height: number) => void
  // The size the picture says it is, which decides how big it sits on the page.
  width: number
  height: number
  close: () => void
}

export type Decode = (file: File) => Promise<Decoded>

export function fromBitmap(bitmap: ImageBitmap): Decoded {
  return {
    width: bitmap.width,
    height: bitmap.height,
    draw: (context, width, height) => context.drawImage(bitmap, 0, 0, width, height),
    close: () => bitmap.close(),
  }
}

/** What the browser reads by itself. */
export const decodeBitmap: Decode = async (file) =>
  fromBitmap(await createImageBitmap(file, { imageOrientation: 'from-image' }))

// Draws the image onto a canvas and encodes it again. Browsers apply the
// EXIF orientation while decoding, so this is what straightens a sideways
// phone photo. It also converts formats pdf-lib cannot embed itself.
async function redraw(picture: Decoded, mime: 'image/png' | 'image/jpeg', detail = 1): Promise<Uint8Array> {
  const width = Math.round(picture.width * detail)
  const height = Math.round(picture.height * detail)
  // This also runs in a worker, which has no document to make a canvas in.
  const canvas =
    typeof document === 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height })
  const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!context) throw new Error('Could not get a 2D canvas')
  picture.draw(context, width, height)

  const blob =
    'convertToBlob' in canvas
      ? await canvas.convertToBlob({ type: mime, quality: 0.92 })
      : await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), mime, 0.92),
        )
  canvas.width = canvas.height = 0
  return new Uint8Array(await blob.arrayBuffer())
}

/** A one-page PDF holding the image. */
export async function imageToPdf(file: File, decode: Decode = decodeBitmap): Promise<Uint8Array> {
  const kind = fileKind(file)
  const doc = await PDFDocument.create()
  const raw = async () => new Uint8Array(await file.arrayBuffer())

  let image: PDFImage
  let size: { width: number; height: number } | undefined
  if (kind === 'png') {
    image = await doc.embedPng(await raw())
  } else if (kind === 'jpeg' && jpegOrientation(await raw()) === 1) {
    // An upright JPEG goes in untouched, so there is no quality loss.
    image = await doc.embedJpg(await raw())
  } else {
    const picture = await decode(file)
    try {
      // Photographs stay photographs, everything else keeps its sharp edges.
      if (kind === 'jpeg' || isHeic(file)) {
        image = await doc.embedJpg(await redraw(picture, 'image/jpeg'))
      } else if (isSvg(file)) {
        const box = fitImage(picture.width, picture.height)
        image = await doc.embedPng(await redraw(picture, 'image/png', (box.width / picture.width) * SVG_DETAIL))
        size = picture
      } else {
        image = await doc.embedPng(await redraw(picture, 'image/png'))
      }
    } finally {
      picture.close()
    }
  }

  const box = fitImage(size?.width ?? image.width, size?.height ?? image.height)
  const page = doc.addPage([box.page.width, box.page.height])
  page.drawImage(image, { x: box.x, y: box.y, width: box.width, height: box.height })
  return doc.save()
}
