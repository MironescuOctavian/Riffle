import { PDFDocument, degrees, grayscale } from 'pdf-lib'
import { createFaces, type Faces } from './pdfFonts'
import {
  CAP_HEIGHT,
  NUMBER_SIZE,
  numberOrigin,
  pageLabel,
  toPageSpace,
  unsupportedCharacters,
  watermarkFontSize,
  watermarkText,
  type ExportOptions,
} from './stamp'

// The part of the page number and watermark code that draws with pdf-lib.
// It lives apart from stamp.ts so that the options, their defaults and the
// geometry can be used without loading pdf-lib.

type Where = {
  /** Position of the first page of `doc` within the finished document. */
  first: number
  /** Pages in the finished document. */
  total: number
}

/**
 * Page numbers and the watermark are drawn on top of the pages, and the
 * properties are written to the document. `where` is for previewing a
 * single page of a larger document, so that its number comes out right.
 */
export async function applyOptions(
  doc: PDFDocument,
  options: ExportOptions,
  where?: Where,
  faces: Faces = createFaces(doc),
) {
  const { numbers, properties } = options
  const mark = watermarkText(options)
  const pages = doc.getPages()
  const position = where ?? { first: 0, total: pages.length }

  const bad = unsupportedCharacters(mark)
  if (bad.length > 0) {
    throw new Error(`These characters cannot be drawn: ${bad.join(' ')}`)
  }

  if (numbers.enabled) {
    // Numbers are only digits and plain words, which Helvetica always has.
    const face = await faces.forText('0')
    const last = numbers.start + position.total - 1

    pages.forEach((page, i) => {
      const index = position.first + i
      if (numbers.skipFirst && index === 0) return

      const label = pageLabel(numbers.format, numbers.start + index, last)
      const box = page.getCropBox()
      const turn = page.getRotation().angle
      const sideways = turn % 180 !== 0
      const origin = numberOrigin(
        numbers.position,
        sideways ? box.height : box.width,
        sideways ? box.width : box.height,
        face.width(label, NUMBER_SIZE),
      )
      const spot = toPageSpace(box, turn, origin, 0)
      face.draw(page, label, {
        x: spot.x,
        y: spot.y,
        size: NUMBER_SIZE,
        color: grayscale(0.25),
        rotate: degrees(spot.angle),
      })
    })
  }

  if (mark !== '') {
    const face = await faces.forText(mark, true)
    const angle = options.watermark.diagonal ? 45 : 0
    const rad = (angle * Math.PI) / 180

    for (const page of pages) {
      const box = page.getCropBox()
      const turn = page.getRotation().angle
      const sideways = turn % 180 !== 0
      const width = sideways ? box.height : box.width
      const height = sideways ? box.width : box.height

      const size = watermarkFontSize(face.width(mark, 100), width, height, angle)
      const textWidth = face.width(mark, size)

      // The text is drawn from its start, so back off from the page centre
      // by half its length along the angle, and half its height across it.
      const start = {
        x: width / 2 - (textWidth / 2) * Math.cos(rad) + ((size * CAP_HEIGHT) / 2) * Math.sin(rad),
        y: height / 2 - (textWidth / 2) * Math.sin(rad) - ((size * CAP_HEIGHT) / 2) * Math.cos(rad),
      }
      const spot = toPageSpace(box, turn, start, angle)
      face.draw(page, mark, {
        x: spot.x,
        y: spot.y,
        size,
        color: grayscale(0.5),
        opacity: options.watermark.opacity,
        rotate: degrees(spot.angle),
      })
    }
  }

  const { title, author, subject, keywords } = properties
  if (title.trim()) doc.setTitle(title.trim())
  if (author.trim()) doc.setAuthor(author.trim())
  if (subject.trim()) doc.setSubject(subject.trim())
  const words = keywords
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
  if (words.length > 0) doc.setKeywords(words)
}
