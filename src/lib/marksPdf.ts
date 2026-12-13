import { LineCapStyle, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { BASELINE, LINE_HEIGHT, parseColor, plainMarks, textLines } from './marks'
import { toPageSpace, unsupportedCharacters, type Box } from './stamp'
import type { Mark } from '../store/types'

/** Characters in the text marks that the PDF font cannot draw. */
export function unsupportedInMarks(marks: Mark[]): string[] {
  // Line breaks split the text into lines and are never drawn themselves.
  const text = marks.flatMap((m) => (m.kind === 'text' ? [m.text] : [])).join('')
  return unsupportedCharacters(text.replace(/\n/g, ''))
}

/**
 * Writes the marks onto a page. `frame` says how the page was laid out when
 * the marks were made: the visible area of the page in its own coordinates
 * and the rotation the PDF itself carries. That is the page before it is
 * cropped or turned by us.
 */
export async function drawMarks(
  page: PDFPage,
  marks: Mark[],
  frame: { box: Box; rotation: number },
  getFont: () => Promise<PDFFont>,
) {
  const bad = unsupportedInMarks(marks)
  if (bad.length > 0) throw new Error(`These characters cannot be drawn: ${bad.join(' ')}`)

  const { box, rotation } = frame
  const sideways = rotation % 180 !== 0
  const width = sideways ? box.height : box.width
  const height = sideways ? box.width : box.height

  // Fractions from the top left, to points from the bottom left of the
  // page as seen, to the page's own coordinates.
  const place = (fx: number, fy: number, offset = 0, angle = 0) =>
    toPageSpace(box, rotation, { x: fx * width, y: height - fy * height - offset }, angle)

  // Signatures are written as the strokes they are made of.
  for (const mark of plainMarks(marks, { width, height })) {
    const [r, g, b] = parseColor(mark.color)
    const color = rgb(r, g, b)

    if (mark.kind === 'text') {
      if (mark.text.trim() === '') continue
      const font = await getFont()
      textLines(mark.text).forEach((line, i) => {
        if (line === '') return
        const spot = place(mark.x, mark.y, (BASELINE + i * LINE_HEIGHT) * mark.size)
        page.drawText(line, {
          x: spot.x,
          y: spot.y,
          size: mark.size,
          font,
          color,
          rotate: degrees(spot.angle),
        })
      })
      continue
    }

    const spots = mark.points.map(([x, y]) => place(x, y))
    if (spots.length === 1) {
      page.drawCircle({ x: spots[0].x, y: spots[0].y, size: mark.width / 2, color, borderWidth: 0 })
      continue
    }
    for (let i = 1; i < spots.length; i++) {
      page.drawLine({
        start: { x: spots[i - 1].x, y: spots[i - 1].y },
        end: { x: spots[i].x, y: spots[i].y },
        thickness: mark.width,
        color,
        lineCap: LineCapStyle.Round,
      })
    }
  }
}
