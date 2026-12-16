import {
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFString,
  TextRenderingMode,
  beginText,
  endText,
  popGraphicsState,
  pushGraphicsState,
  setCharacterSqueeze,
  setFontAndSize,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  type PDFRef,
} from 'pdf-lib'
import type { Turn } from './ocrOrientation'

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

// A font with no letter shapes, for text that is never seen. Each code in it
// is the Unicode value itself, so any script can be written without carrying
// a font for it: the file only has to say which characters are where.
const ADVANCE = 0.5

function hiddenFont(doc: PDFDocument): PDFRef {
  const { context } = doc
  const hex = (n: number) => n.toString(16).padStart(2, '0')
  // A range may not cross from one first byte to the next, hence 256 of them.
  const ranges = Array.from({ length: 256 }, (_, i) => `<${hex(i)}00> <${hex(i)}ff> <${hex(i)}00>`)
  const blocks = [0, 100, 200].map((from) => {
    const block = ranges.slice(from, from + 100)
    return `${block.length} beginbfrange\n${block.join('\n')}\nendbfrange`
  })
  const toUnicode = context.register(
    context.flateStream(
      `/CIDInit /ProcSet findresource begin 12 dict begin begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def /CMapType 2 def
1 begincodespacerange <0000> <ffff> endcodespacerange
${blocks.join('\n')}
endcmap CMapName currentdict /CMap defineresource pop end end`,
    ),
  )
  const descriptor = context.register(
    context.obj({
      Type: 'FontDescriptor',
      FontName: 'Hidden',
      Flags: 4,
      FontBBox: [0, -200, 500, 800],
      ItalicAngle: 0,
      Ascent: 800,
      Descent: -200,
      CapHeight: 700,
      StemV: 80,
    }),
  )
  const letters = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'CIDFontType2',
      BaseFont: 'Hidden',
      CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 },
      FontDescriptor: descriptor,
      DW: ADVANCE * 1000,
      CIDToGIDMap: 'Identity',
    }),
  )
  return context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'Type0',
      BaseFont: 'Hidden',
      Encoding: 'Identity-H',
      DescendantFonts: [letters],
      ToUnicode: toUnicode,
    }),
  )
}

// Readers put right-to-left text back in reading order themselves, so it has
// to be written the way it looks: last letter first.
const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufefc]/

// Chinese and Japanese are written without spaces, and the recogniser often
// returns them a character at a time.
const UNSPACED = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]$/

/** The word as two-byte codes, then a space if words are kept apart by one. */
function encode(word: string) {
  const text = RIGHT_TO_LEFT.test(word) ? [...word].reverse().join('') : word
  let codes = ''
  for (let i = 0; i < text.length; i++) codes += text.charCodeAt(i).toString(16).padStart(4, '0')
  return PDFHexString.of(UNSPACED.test(word) ? codes : `${codes}0020`)
}

/**
 * Writes the recognised words onto their pages as invisible text, so the
 * file can be searched and copied from while the scan stays what is seen.
 */
export async function addTextLayer(bytes: Uint8Array, pages: OcrPage[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes)
  const all = doc.getPages()
  let font: PDFRef | undefined

  for (const { pageIndex, words, turn = 0 } of pages) {
    const page = all[pageIndex]
    if (!page || words.length === 0) continue

    const box = page.getCropBox()
    const rotation = ((page.getRotation().angle % 360) + 360) % 360
    const frame: Frame = { x: box.x, y: box.y, width: box.width, height: box.height, rotation }
    // The page as it was read: a quarter turn swaps its sides.
    const sideways = (rotation + turn) % 180 !== 0
    const readWidth = sideways ? box.height : box.width
    const readHeight = sideways ? box.width : box.height

    let name: PDFName | undefined
    for (const word of words) {
      const wordWidth = (word.right - word.left) * readWidth
      const wordHeight = (word.bottom - word.top) * readHeight
      if (!(wordWidth > 0) || !(wordHeight > 0) || !word.text) continue

      name ??= page.node.newFontDictionary('Ocr', (font ??= hiddenFont(doc)))
      const size = wordHeight * 0.8
      // Stretched or squeezed so that the word covers the word in the picture.
      const squeeze = (wordWidth / (word.text.length * ADVANCE * size)) * 100
      const start = unturn(word.left, word.bottom - (word.bottom - word.top) * DESCENT, turn)
      const [x, y] = toPageSpace(...start, frame)
      const angle = (((rotation + turn) % 360) * Math.PI) / 180
      const cos = Math.round(Math.cos(angle))
      const sin = Math.round(Math.sin(angle))

      page.pushOperators(
        pushGraphicsState(),
        beginText(),
        setTextRenderingMode(TextRenderingMode.Invisible),
        setFontAndSize(name, size),
        setCharacterSqueeze(squeeze),
        setTextMatrix(cos, sin, -sin, cos, x, y),
        showText(encode(word.text)),
        endText(),
        popGraphicsState(),
      )
    }
  }

  return doc.save()
}
