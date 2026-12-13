import {
  StandardFonts,
  degrees,
  type Color,
  type Degrees,
  type PDFDocument,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib'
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
  draw(page: PDFPage, text: string, paint: Paint): void
}

type Part = { font: PDFFont; has: Set<number> }

// Tests have no fetch for the font files, so they swap in a reader.
let override: FontLoader | undefined
export const setFontLoader = (loader: FontLoader | undefined) => {
  override = loader
}

export type Faces = ReturnType<typeof createFaces>

export function createFaces(doc: PDFDocument, load?: FontLoader) {
  const standard = new Map<boolean, Promise<Face>>()
  const noto = new Map<boolean, Promise<Face>>()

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
      return letters.every(isStandard) ? standardFace(bold) : notoFace(bold)
    },
  }
}

function single(font: PDFFont): Face {
  return {
    width: (text, size) => font.widthOfTextAtSize(text, size),
    draw: (page, text, paint) => page.drawText(text, { ...paint, font }),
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
