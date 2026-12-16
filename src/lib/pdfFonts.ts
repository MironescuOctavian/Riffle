import {
  ColorTypes,
  RotationTypes,
  StandardFonts,
  degrees,
  type Color,
  type Degrees,
  type PDFDocument,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib'
import { inNoto } from './fontCoverage'
import { browserPainter, type Painter } from './pictureText'
import { isStandard } from './stamp'

/**
 * Text is drawn with the standard Helvetica whenever it can be, which costs
 * the file nothing. Text with anything outside Windows-1252 (Romanian ă ș ț,
 * Polish, Czech...) is drawn with Noto Sans, embedded as a subset so only the
 * letters used end up in the file.
 *
 * Noto Sans ships as two files per weight, Latin and Latin Extended, so a
 * string is cut into runs and each run is drawn with the file that has its
 * letters.
 *
 * Scripts neither has are drawn as pictures, see pictureText.ts.
 */

export type FontFile = 'latin-400' | 'latin-ext-400' | 'latin-700' | 'latin-ext-700'

/** Gives the bytes of a bundled font file. */
export type FontLoader = (file: FontFile) => Promise<Uint8Array | ArrayBuffer>

type Paint = {
  x: number
  y: number
  size: number
  color?: Color
  rotate?: Degrees
  opacity?: number
}

export type Face = {
  width(text: string, size: number): number
  draw(page: PDFPage, text: string, paint: Paint): void | Promise<void>
}

type Part = { font: PDFFont; has: Set<number> }

// Tests have no fetch for the font files, so they swap in a reader.
let override: FontLoader | undefined
export const setFontLoader = (loader: FontLoader | undefined) => {
  override = loader
}

// Nor a canvas to paint on.
let painterOverride: Painter | undefined
export const setPainter = (painter: Painter | undefined) => {
  painterOverride = painter
}

export type Faces = ReturnType<typeof createFaces>

export function createFaces(doc: PDFDocument, load?: FontLoader) {
  const standard = new Map<boolean, Promise<Face>>()
  const noto = new Map<boolean, Promise<Face>>()
  const pictures = new Map<boolean, Face>()

  function pictureFaceFor(bold: boolean) {
    let face = pictures.get(bold)
    if (!face) pictures.set(bold, (face = pictureFace(doc, bold, painterOverride ?? browserPainter)))
    return face
  }

  function standardFace(bold: boolean) {
    let face = standard.get(bold)
    if (!face) {
      face = doc
        .embedFont(bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica)
        .then(single)
      standard.set(bold, face)
    }
    return face
  }

  function notoFace(bold: boolean) {
    let face = noto.get(bold)
    if (!face) {
      face = (async () => {
        const read = load ?? override ?? (await import('./fontFiles')).loadFontFile
        doc.registerFontkit((await import('@pdf-lib/fontkit')).default)
        const weight = bold ? '700' : '400'
        const parts: Part[] = []
        for (const file of [`latin-${weight}`, `latin-ext-${weight}`] as const) {
          const font = await doc.embedFont(await read(file), { subset: true })
          parts.push({ font, has: new Set(font.getCharacterSet()) })
        }
        return runs(parts)
      })()
      noto.set(bold, face)
    }
    return face
  }

  return {
    /** The face to draw `text` with. */
    async forText(text: string, bold = false): Promise<Face> {
      // Line breaks only split a mark into lines and are never drawn.
      const letters = [...text].filter((c) => c !== '\n')
      if (letters.every(isStandard)) return standardFace(bold)
      const bundled = letters.every((c) => isStandard(c) || inNoto(c.codePointAt(0)!))
      return bundled ? notoFace(bold) : pictureFaceFor(bold)
    },
  }
}

function single(font: PDFFont): Face {
  return {
    width: (text, size) => font.widthOfTextAtSize(text, size),
    draw: (page, text, paint) => page.drawText(text, { ...paint, font }),
  }
}

const channel = (value: number) => Math.round(value * 255)

function cssColor(color: Color | undefined) {
  if (color?.type === ColorTypes.RGB) return `rgb(${channel(color.red)} ${channel(color.green)} ${channel(color.blue)})`
  const gray = color?.type === ColorTypes.Grayscale ? channel(color.gray) : 0
  return `rgb(${gray} ${gray} ${gray})`
}

function pictureFace(doc: PDFDocument, bold: boolean, painter: Painter): Face {
  // The same words in the same colour are stored once, however many pages have them.
  const made = new Map<string, ReturnType<typeof make>>()

  async function make(text: string, color: string) {
    const picture = await painter.paint(text, bold, color)
    return { ...picture, image: await doc.embedPng(picture.png) }
  }

  return {
    width: (text, size) => painter.measure(text, bold) * size,

    async draw(page, text, { x, y, size, color, rotate, opacity }) {
      const css = cssColor(color)
      const key = `${css} ${text}`
      let pending = made.get(key)
      if (!pending) made.set(key, (pending = make(text, css)))
      const { image, width, height, left, bottom } = await pending

      // The picture is placed by its corner, which is down and back from
      // where the text starts, along the angle the text runs at.
      const angle = rotate?.type === RotationTypes.Degrees ? rotate.angle : 0
      const rad = (angle * Math.PI) / 180
      page.drawImage(image, {
        x: x - left * size * Math.cos(rad) + bottom * size * Math.sin(rad),
        y: y - left * size * Math.sin(rad) - bottom * size * Math.cos(rad),
        width: width * size,
        height: height * size,
        rotate: degrees(angle),
        opacity,
      })
    },
  }
}

// A face made of several fonts, each drawing the letters it has.
function runs(parts: Part[]): Face {
  function split(text: string) {
    const pieces: { part: Part; text: string }[] = []
    for (const char of text) {
      const part = parts.find((p) => p.has.has(char.codePointAt(0)!)) ?? parts[0]
      const last = pieces[pieces.length - 1]
      if (last && last.part === part) last.text += char
      else pieces.push({ part, text: char })
    }
    return pieces
  }

  return {
    width: (text, size) =>
      split(text).reduce((sum, p) => sum + p.part.font.widthOfTextAtSize(p.text, size), 0),

    draw(page, text, paint) {
      const angle = paint.rotate?.angle ?? 0
      const rad = (angle * Math.PI) / 180
      let advance = 0
      for (const piece of split(text)) {
        page.drawText(piece.text, {
          ...paint,
          x: paint.x + advance * Math.cos(rad),
          y: paint.y + advance * Math.sin(rad),
          font: piece.part.font,
          rotate: degrees(angle),
        })
        advance += piece.part.font.widthOfTextAtSize(piece.text, paint.size)
      }
    },
  }
}
