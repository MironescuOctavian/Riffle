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

type Decoded = {
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void
  // The size the picture says it is, which decides how big it sits on the page.
  width: number
  height: number
  close: () => void
}

const extension = (file: File) => file.name.toLowerCase().split('.').pop() ?? ''
const isSvg = (file: File) => file.type === 'image/svg+xml' || extension(file) === 'svg'
const isHeic = (file: File) => /hei[cf]/.test(file.type) || ['heic', 'heif'].includes(extension(file))

// A drawing has no pixels of its own, so it is rasterised well above the size
// it will be shown at, about 220 dpi on the page.
const SVG_DETAIL = 3

async function decodeSvg(file: File): Promise<Decoded> {
  const url = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }))
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
  // A drawing without a width and height of its own reports zero.
  const viewBox = (await file.text()).match(/viewBox\s*=\s*["']\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)/)
  const width = image.naturalWidth || Number(viewBox?.[1]) || 600
  const height = image.naturalHeight || Number(viewBox?.[2]) || 600
  return {
    width,
    height,
    draw: (context, w, h) => context.drawImage(image, 0, 0, w, h),
    close: () => URL.revokeObjectURL(url),
  }
}

async function decode(file: File): Promise<Decoded> {
  if (isSvg(file)) return decodeSvg(file)

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (err) {
    if (!isHeic(file)) throw err
    // Only Safari reads HEIC itself. Elsewhere a decoder is fetched, once one turns up.
    const { heicTo } = await import('heic-to')
    bitmap = await heicTo({ blob: file, type: 'bitmap' })
  }
  return {
    width: bitmap.width,
    height: bitmap.height,
    draw: (context, w, h) => context.drawImage(bitmap, 0, 0, w, h),
    close: () => bitmap.close(),
  }
}

// Draws the image onto a canvas and encodes it again. Browsers apply the
// EXIF orientation while decoding, so this is what straightens a sideways
// phone photo. It also converts formats pdf-lib cannot embed itself.
async function redraw(picture: Decoded, mime: 'image/png' | 'image/jpeg', detail = 1): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * detail)
  canvas.height = Math.round(picture.height * detail)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not get a 2D canvas')
  picture.draw(context, canvas.width, canvas.height)

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), mime, 0.92),
  )
  canvas.width = canvas.height = 0
  return new Uint8Array(await blob.arrayBuffer())
}

/** A one-page PDF holding the image. */
export async function imageToPdf(file: File): Promise<Uint8Array> {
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
