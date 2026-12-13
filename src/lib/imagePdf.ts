import { PDFDocument, type PDFImage } from 'pdf-lib'
import { A4 } from './blank'
import { jpegOrientation } from './exif'
import { fileKind } from './fileTypes'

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

// Draws the image onto a canvas and encodes it again. Browsers apply the
// EXIF orientation while decoding, so this is what straightens a sideways
// phone photo. It also converts formats pdf-lib cannot embed itself.
async function redraw(file: File, mime: 'image/png' | 'image/jpeg'): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not get a 2D canvas')
    context.drawImage(bitmap, 0, 0)

    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), mime, 0.92),
    )
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    bitmap.close()
  }
}

/** A one-page PDF holding the image. */
export async function imageToPdf(file: File): Promise<Uint8Array> {
  const kind = fileKind(file)
  const raw = new Uint8Array(await file.arrayBuffer())
  const doc = await PDFDocument.create()

  let image: PDFImage
  if (kind === 'png') {
    image = await doc.embedPng(raw)
  } else if (kind === 'jpeg') {
    // An upright JPEG goes in untouched, so there is no quality loss.
    const upright = jpegOrientation(raw) === 1
    image = await doc.embedJpg(upright ? raw : await redraw(file, 'image/jpeg'))
  } else {
    image = await doc.embedPng(await redraw(file, 'image/png'))
  }

  const box = fitImage(image.width, image.height)
  const page = doc.addPage([box.page.width, box.page.height])
  page.drawImage(image, { x: box.x, y: box.y, width: box.width, height: box.height })
  return doc.save()
}
