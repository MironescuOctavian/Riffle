import { LineCapStyle, degrees, rgb, type PDFPage } from 'pdf-lib'
import {
  BASELINE,
  HIGHLIGHT_OPACITY,
  LINE_HEIGHT,
  arrowHead,
  parseColor,
  plainMarks,
  textLines,
  unsupportedInMarks,
} from './marks'
import type { Faces } from './pdfFonts'
import { toPageSpace, type Box } from './stamp'
import type { Mark } from '../store/types'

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
  faces: Faces,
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
      const face = await faces.forText(mark.text)
      textLines(mark.text).forEach((line, i) => {
        if (line === '') return
        const spot = place(mark.x, mark.y, (BASELINE + i * LINE_HEIGHT) * mark.size)
        face.draw(page, line, {
          x: spot.x,
          y: spot.y,
          size: mark.size,
          color,
          rotate: degrees(spot.angle),
        })
      })
      continue
    }

    if (mark.kind === 'shape') {
      const a = place(mark.x1, mark.y1)
      const b = place(mark.x2, mark.y2)
      if (mark.shape === 'arrow') {
        const tip = { x: b.x, y: b.y }
        const line = (start: { x: number; y: number }, end: { x: number; y: number }) =>
          page.drawLine({ start, end, thickness: mark.width, color, lineCap: LineCapStyle.Round })
        line({ x: a.x, y: a.y }, tip)
        for (const [hx, hy] of arrowHead(mark, { width, height })) {
          const head = place(hx, hy)
          line({ x: head.x, y: head.y }, tip)
        }
      } else {
        // A quarter turn keeps a box upright, so its two corners are enough.
        const box = {
          x: Math.min(a.x, b.x),
          y: Math.min(a.y, b.y),
          width: Math.abs(a.x - b.x),
          height: Math.abs(a.y - b.y),
        }
        if (mark.shape === 'redact') {
          page.drawRectangle({ ...box, color, borderWidth: 0 })
        } else if (mark.shape === 'highlight') {
          page.drawRectangle({ ...box, color, opacity: HIGHLIGHT_OPACITY, borderWidth: 0 })
        } else {
          page.drawRectangle({ ...box, borderColor: color, borderWidth: mark.width })
        }
      }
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
