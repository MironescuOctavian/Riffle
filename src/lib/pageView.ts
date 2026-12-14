import type { PDFPageProxy } from 'pdfjs-dist'
import type { Mark, PageItem } from '../store/types'
import { NO_CROP, rotateCrop } from './crop'
import {
  BASELINE,
  HIGHLIGHT_OPACITY,
  LINE_HEIGHT,
  arrowHead,
  plainMarks,
  rotatePoint,
  textLines,
  type Measure,
  type Point,
} from './marks'
import { isStandard } from './stamp'

/**
 * How a page looks once its rotation and crop are applied, in PDF points
 * (1/72 inch). `width` and `height` are the whole page as displayed, the
 * `crop` ones the part that is kept.
 */
export function describePage(
  pdfPage: Pick<PDFPageProxy, 'rotate' | 'getViewport'>,
  item: PageItem,
  withCrop = true,
) {
  // Some PDFs carry their own rotation, ours is applied on top of it.
  const rotation = (pdfPage.rotate + item.rotation) % 360
  const { width, height } = pdfPage.getViewport({ scale: 1, rotation })
  const inset = withCrop && item.crop ? rotateCrop(item.crop, item.rotation) : NO_CROP

  return {
    rotation,
    width,
    height,
    inset,
    cropWidth: width * (1 - inset.left - inset.right),
    cropHeight: height * (1 - inset.top - inset.bottom),
  }
}

/* ---- Marks on a canvas ---- */

// Arial and Helvetica have the same letter widths, and the PDF uses
// Helvetica, so text takes the same room here as in the file.
export const MARK_FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif'

// Text with letters Helvetica lacks (Romanian ă ș ț, say) is written into the
// PDF with Noto Sans, so it is shown with Noto Sans here too.
const NOTO_FONT = '"Noto Sans Variable", "Noto Sans", sans-serif'
export const markFont = (text: string) =>
  [...text].every((c) => c === '\n' || isStandard(c)) ? MARK_FONT : NOTO_FONT

let ruler: CanvasRenderingContext2D | null | undefined

/** Width of a line of mark text, for fitting boxes to it. */
export const measureLine: Measure = (line, size) => {
  ruler ??= document.createElement('canvas').getContext('2d')
  if (!ruler) return line.length * size * 0.55
  ruler.font = `${size}px ${markFont(line)}`
  return ruler.measureText(line).width
}

/** Where a page sits on a canvas, for drawing marks onto it. */
export type Placement = {
  // Our rotation of the page, which turns the marks with it.
  rotation: number
  // The whole page as displayed, in points.
  width: number
  height: number
  // The top left of the part that is on the canvas, in points.
  originX: number
  originY: number
  // Canvas pixels per point.
  scale: number
}

export function paintMarks(ctx: CanvasRenderingContext2D, marks: Mark[], place: Placement) {
  const to = (p: Point): Point => {
    const [x, y] = rotatePoint(p, place.rotation)
    return [(x * place.width - place.originX) * place.scale, (y * place.height - place.originY) * place.scale]
  }

  // The page as it is stored, before our rotation, which marks are placed on.
  const sideways = place.rotation % 180 !== 0
  const stored = sideways ? { width: place.height, height: place.width } : { width: place.width, height: place.height }

  for (const mark of plainMarks(marks, stored)) {
    ctx.save()
    ctx.fillStyle = mark.color
    ctx.strokeStyle = mark.color

    if (mark.kind === 'shape') {
      const a = to([mark.x1, mark.y1])
      const b = to([mark.x2, mark.y2])
      if (mark.shape === 'arrow') {
        ctx.lineWidth = mark.width * place.scale
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        const [h1, h2] = arrowHead(mark, stored).map(to)
        ctx.beginPath()
        ctx.moveTo(a[0], a[1])
        ctx.lineTo(b[0], b[1])
        ctx.moveTo(h1[0], h1[1])
        ctx.lineTo(b[0], b[1])
        ctx.lineTo(h2[0], h2[1])
        ctx.stroke()
      } else {
        // A quarter turn keeps a box upright, so two corners are enough.
        const left = Math.min(a[0], b[0])
        const top = Math.min(a[1], b[1])
        const w = Math.abs(a[0] - b[0])
        const h = Math.abs(a[1] - b[1])
        if (mark.shape === 'redact') {
          ctx.fillRect(left, top, w, h)
        } else if (mark.shape === 'highlight') {
          ctx.globalAlpha = HIGHLIGHT_OPACITY
          ctx.fillRect(left, top, w, h)
        } else {
          ctx.lineWidth = mark.width * place.scale
          ctx.lineJoin = 'miter'
          ctx.strokeRect(left, top, w, h)
        }
      }
    } else if (mark.kind === 'draw') {
      ctx.lineWidth = mark.width * place.scale
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      const points = mark.points.map(to)
      if (points.length === 1) {
        ctx.beginPath()
        ctx.arc(points[0][0], points[0][1], ctx.lineWidth / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.beginPath()
        points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
        ctx.stroke()
      }
    } else {
      // Text turns with the page, about its own top left corner.
      const [x, y] = to([mark.x, mark.y])
      ctx.translate(x, y)
      ctx.rotate((place.rotation * Math.PI) / 180)
      ctx.font = `${mark.size * place.scale}px ${markFont(mark.text)}`
      ctx.textBaseline = 'alphabetic'
      textLines(mark.text).forEach((line, i) => {
        ctx.fillText(line, 0, (BASELINE + i * LINE_HEIGHT) * mark.size * place.scale)
      })
    }
    ctx.restore()
  }
}

export function placementFor(info: ReturnType<typeof describePage>, item: PageItem, scale: number): Placement {
  return {
    rotation: item.rotation,
    width: info.width,
    height: info.height,
    originX: info.inset.left * info.width,
    originY: info.inset.top * info.height,
    scale,
  }
}

/**
 * Draws the visible part of a page onto `canvas`, which is resized to fit.
 * The whole page is laid out at `scale` and shifted so that only the kept
 * part lands on the canvas. Pass `crop: false` to draw the whole page, and
 * `marks: false` to leave the page's marks off, for a caller that draws
 * them itself.
 */
export function renderRegion(
  pdfPage: PDFPageProxy,
  item: PageItem,
  scale: number,
  canvas: HTMLCanvasElement,
  options: { crop?: boolean; marks?: boolean; intent?: 'display' | 'print' } = {},
): { promise: Promise<void>; cancel: () => void } {
  const info = describePage(pdfPage, item, options.crop ?? true)

  canvas.width = Math.max(1, Math.round(info.cropWidth * scale))
  canvas.height = Math.max(1, Math.round(info.cropHeight * scale))

  const viewport = pdfPage.getViewport({
    scale,
    rotation: info.rotation,
    offsetX: -info.inset.left * info.width * scale,
    offsetY: -info.inset.top * info.height * scale,
  })
  const task = pdfPage.render({ canvas, viewport, intent: options.intent })

  return {
    cancel: () => task.cancel(),
    promise: task.promise.then(() => {
      const ctx = canvas.getContext('2d')
      if ((options.marks ?? true) && item.marks?.length && ctx) {
        paintMarks(ctx, item.marks, placementFor(info, item, scale))
      }
    }),
  }
}
