import { PDFDocument, degrees } from 'pdf-lib'
import type { Turn } from './ocrOrientation'
import { createFaces } from './pdfFonts'

/**
 * A word found on a scanned page. The box is in fractions of the page as the
 * PDF displays it (its own rotation applied), from the top left, which is
 * the frame the rest of the app uses for text.
 */
export type OcrWord = { text: string; left: number; top: number; right: number; bottom: number }
export type OcrPage = {
  pageIndex: number
  words: OcrWord[]
  /** If the scan lay on its side, the turn that was needed to read it. The word boxes are in that frame. */
  turn?: Turn
}

/** Where a point of the picture as it was read lies on the page as displayed. */
export function unturn(fx: number, fy: number, turn: Turn): [number, number] {
  switch (turn) {
    case 90:
      return [fy, 1 - fx]
    case 180:
      return [1 - fx, 1 - fy]
    case 270:
      return [1 - fy, fx]
    default:
      return [fx, fy]
  }
}

type Frame = { x: number; y: number; width: number; height: number; rotation: number }

/** Where a point of the displayed page lies on the page's own (unrotated) space. */
export function toPageSpace(fx: number, fy: number, f: Frame): [number, number] {
  switch (f.rotation) {
    case 90:
      return [f.x + fy * f.width, f.y + fx * f.height]
    case 180:
      return [f.x + (1 - fx) * f.width, f.y + fy * f.height]
    case 270:
      return [f.x + (1 - fy) * f.width, f.y + (1 - fx) * f.height]
    default:
      return [f.x + fx * f.width, f.y + (1 - fy) * f.height]
  }
}

// Letters sit a little above the bottom of a word's box.
const DESCENT = 0.2

/**
 * Writes the recognised words onto their pages as invisible text, so the
 * file can be searched and copied from while the scan stays what is seen.
 */
export async function addTextLayer(bytes: Uint8Array, pages: OcrPage[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes)
  const faces = createFaces(doc)
  const all = doc.getPages()

  for (const { pageIndex, words, turn = 0 } of pages) {
    const page = all[pageIndex]
    if (!page || words.length === 0) continue

    const box = page.getCropBox()
    const rotation = ((page.getRotation().angle % 360) + 360) % 360
    const frame: Frame = { x: box.x, y: box.y, width: box.width, height: box.height, rotation }
    // The page as displayed: a quarter turn swaps its sides.
    const sideways = (rotation + turn) % 180 !== 0
    const readWidth = sideways ? box.height : box.width
    const readHeight = sideways ? box.width : box.height

    for (const word of words) {
      const wordWidth = (word.right - word.left) * readWidth
      const wordHeight = (word.bottom - word.top) * readHeight
      if (!(wordWidth > 0) || !(wordHeight > 0)) continue

      try {
        // A trailing space keeps the words apart when the text is read back.
        const text = `${word.text} `
        const face = await faces.forText(text)
        let size = wordHeight * 0.8
        const natural = face.width(word.text, size)
        if (natural > 0) size = Math.max(1, Math.min(size * 1.5, (size * wordWidth) / natural))

        const start = unturn(word.left, word.bottom - (word.bottom - word.top) * DESCENT, turn)
        const [x, y] = toPageSpace(...start, frame)
        face.draw(page, text, { x, y, size, rotate: degrees((rotation + turn) % 360), opacity: 0 })
      } catch {
        // A word with letters no font here has is skipped, not fatal.
      }
    }
  }

  return doc.save()
}
