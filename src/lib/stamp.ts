import type { Level } from './compress'
import { inNoto } from './fontCoverage'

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
  /** Needed to open whatever is exported. Empty for none. Never stored. */
  password: string
  /** How hard to shrink the pictures in the file. */
  compress: Level
  /** Leave nothing outside a crop in the file. */
  removeCropped: boolean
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
  password: '',
  compress: 'off',
  removeCropped: false,
}

const MARGIN = 28
export const NUMBER_SIZE = 10
// Height of a capital letter in Helvetica, as a fraction of the font size.
export const CAP_HEIGHT = 0.72

export function watermarkText(options: ExportOptions): string {
  return options.watermark.enabled ? options.watermark.text.trim() : ''
}

export function hasProperties(options: ExportOptions): boolean {
  return Object.values(options.properties).some((v) => v.trim() !== '')
}

/** How many of these features will change the output. */
export function activeCount(options: ExportOptions): number {
  return [
    options.numbers.enabled,
    watermarkText(options) !== '',
    options.password !== '',
    options.compress !== 'off',
    options.removeCropped,
    hasProperties(options),
  ].filter(Boolean).length
}

/* ---- Text the fonts can draw ---- */

// The standard PDF fonts only cover the Windows-1252 character set. Text with
// anything else is drawn with the bundled Noto Sans (see pdfFonts.ts), which
// adds the rest of the Latin alphabets, Romanian among them.
const CP1252_EXTRAS = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'

/** Can the standard PDF font draw it? Text made only of these needs no embedded font. */
export function isStandard(char: string): boolean {
  const code = char.codePointAt(0)!
  return (
    (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || CP1252_EXTRAS.includes(char)
  )
}

function isDrawable(char: string): boolean {
  return isStandard(char) || inNoto(char.codePointAt(0)!)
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
