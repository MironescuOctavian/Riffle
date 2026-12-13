import { PDFDocument, StandardFonts, degrees, grayscale } from 'pdf-lib'

export type NumberPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'

export type NumberFormat = 'n' | 'n-of-total' | 'page-n-of-total'

export type ExportOptions = {
  numbers: {
    enabled: boolean
    position: NumberPosition
    format: NumberFormat
    start: number
    skipFirst: boolean
  }
  watermark: {
    enabled: boolean
    text: string
    opacity: number
    diagonal: boolean
  }
  properties: {
    title: string
    author: string
    subject: string
    keywords: string
  }
}

export const DEFAULT_OPTIONS: ExportOptions = {
  numbers: {
    enabled: false,
    position: 'bottom-center',
    format: 'n',
    start: 1,
    skipFirst: false,
  },
  watermark: { enabled: false, text: '', opacity: 0.2, diagonal: true },
  properties: { title: '', author: '', subject: '', keywords: '' },
}

const MARGIN = 28
const NUMBER_SIZE = 10
// Height of a capital letter in Helvetica, as a fraction of the font size.
const CAP_HEIGHT = 0.72

export function watermarkText(options: ExportOptions): string {
  return options.watermark.enabled ? options.watermark.text.trim() : ''
}

export function hasProperties(options: ExportOptions): boolean {
  return Object.values(options.properties).some((v) => v.trim() !== '')
}

/** How many of the three features will change the output. */
export function activeCount(options: ExportOptions): number {
  return (
    Number(options.numbers.enabled) + Number(watermarkText(options) !== '') + Number(hasProperties(options))
  )
}

/* ---- Text the built-in font can draw ---- */

// The standard PDF fonts only cover the Windows-1252 character set.
const CP1252_EXTRAS = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'

function isDrawable(char: string): boolean {
  const code = char.codePointAt(0)!
  return (
    (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || CP1252_EXTRAS.includes(char)
  )
}

/** Characters in the text that the font cannot draw, without repeats. */
export function unsupportedCharacters(text: string): string[] {
  return [...new Set([...text].filter((c) => !isDrawable(c)))]
}

/* ---- Geometry ---- */

export function pageLabel(format: NumberFormat, n: number, total: number): string {
  if (format === 'n-of-total') return `${n} / ${total}`
  if (format === 'page-n-of-total') return `Page ${n} of ${total}`
  return String(n)
}

/**
 * Where the text starts, measured on the page as it looks (origin at the
 * bottom left), for a number of the given width.
 */
export function numberOrigin(
  position: NumberPosition,
  width: number,
  height: number,
  textWidth: number,
  size: number = NUMBER_SIZE,
) {
  const [vertical, horizontal] = position.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right']
  const x =
    horizontal === 'left'
      ? MARGIN
      : horizontal === 'right'
        ? width - MARGIN - textWidth
        : (width - textWidth) / 2
  const y = vertical === 'bottom' ? MARGIN : height - MARGIN - size * CAP_HEIGHT
  return { x, y }
}

export type Box = { x: number; y: number; width: number; height: number }

/**
 * Pages can carry a rotation flag that turns them when displayed, and what
 * you draw in the page's own coordinates turns with it. This converts a
 * point and text angle, given as seen on screen (origin at the bottom left
 * of the displayed page, angle counter-clockwise in degrees), into the
 * coordinates and angle to draw with.
 *
 * `box` is the unrotated visible area of the page.
 */
export function toPageSpace(
  box: Box,
  rotation: number,
  point: { x: number; y: number },
  angle: number,
) {
  const { x: bx, y: by, width: w, height: h } = box
  const turn = ((rotation % 360) + 360) % 360
  const at =
    turn === 90
      ? { x: bx + w - point.y, y: by + point.x }
      : turn === 180
        ? { x: bx + w - point.x, y: by + h - point.y }
        : turn === 270
          ? { x: bx + point.y, y: by + h - point.x }
          : { x: bx + point.x, y: by + point.y }
  return { ...at, angle: (((angle + turn) % 360) + 360) % 360 }
}

/**
 * Font size that lets the text, turned by `angle`, sit inside the page with
 * some room to spare. `widthAt100` is the text's width at size 100.
 */
export function watermarkFontSize(widthAt100: number, width: number, height: number, angle: number) {
  const rad = (angle * Math.PI) / 180
  const c = Math.abs(Math.cos(rad))
  const s = Math.abs(Math.sin(rad))
  const textHeight = 100 * CAP_HEIGHT

  const boxWidth = widthAt100 * c + textHeight * s
  const boxHeight = widthAt100 * s + textHeight * c
  const fit = Math.min((0.85 * width) / boxWidth, (0.85 * height) / boxHeight)
  return Math.min(Math.max(100 * fit, 8), 200)
}

/* ---- Applying it ---- */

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
export async function applyOptions(doc: PDFDocument, options: ExportOptions, where?: Where) {
  const { numbers, properties } = options
  const mark = watermarkText(options)
  const pages = doc.getPages()
  const position = where ?? { first: 0, total: pages.length }

  const bad = unsupportedCharacters(mark)
  if (bad.length > 0) {
    throw new Error(`These characters cannot be drawn: ${bad.join(' ')}`)
  }

  if (numbers.enabled) {
    const font = await doc.embedFont(StandardFonts.Helvetica)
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
        font.widthOfTextAtSize(label, NUMBER_SIZE),
      )
      const spot = toPageSpace(box, turn, origin, 0)
      page.drawText(label, {
        x: spot.x,
        y: spot.y,
        size: NUMBER_SIZE,
        font,
        color: grayscale(0.25),
        rotate: degrees(spot.angle),
      })
    })
  }

  if (mark !== '') {
    const font = await doc.embedFont(StandardFonts.HelveticaBold)
    const angle = options.watermark.diagonal ? 45 : 0
    const rad = (angle * Math.PI) / 180

    for (const page of pages) {
      const box = page.getCropBox()
      const turn = page.getRotation().angle
      const sideways = turn % 180 !== 0
      const width = sideways ? box.height : box.width
      const height = sideways ? box.width : box.height

      const size = watermarkFontSize(font.widthOfTextAtSize(mark, 100), width, height, angle)
      const textWidth = font.widthOfTextAtSize(mark, size)

      // The text is drawn from its start, so back off from the page centre
      // by half its length along the angle, and half its height across it.
      const start = {
        x: width / 2 - (textWidth / 2) * Math.cos(rad) + ((size * CAP_HEIGHT) / 2) * Math.sin(rad),
        y: height / 2 - (textWidth / 2) * Math.sin(rad) - ((size * CAP_HEIGHT) / 2) * Math.cos(rad),
      }
      const spot = toPageSpace(box, turn, start, angle)
      page.drawText(mark, {
        x: spot.x,
        y: spot.y,
        size,
        font,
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
