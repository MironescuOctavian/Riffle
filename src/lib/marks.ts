import type { DrawMark, Mark, ShapeMark, SignMark, TextMark } from '../store/types'
import { unsupportedCharacters } from './stamp'

export type Point = [number, number]

// Where the first line's baseline sits below the top of a text mark, and
// how far apart lines are, both as a multiple of the font size. The canvas,
// the editor and the PDF all use these, so text lands in the same place.
export const BASELINE = 0.95
export const LINE_HEIGHT = 1.2

export const COLORS = ['#111111', '#d93025', '#1a73e8', '#188038', '#f29900']

export const TEXT_SIZES = { min: 8, max: 72, default: 18 }
export const PEN_WIDTHS = { min: 1, max: 14, default: 3 }
// Width of a signature as a percentage of the page's width.
export const SIGN_WIDTHS = { min: 8, max: 80, default: 30 }
export const SHAPE_WIDTHS = { min: 1, max: 12, default: 2 }

// How see-through a highlight is, in the canvas and in the PDF.
export const HIGHLIGHT_OPACITY = 0.35

// The colours a highlighter starts from: lighter than the pen colours.
export const HIGHLIGHT_COLORS = ['#ffeb3b', '#7bed9f', '#ff9ff3', '#74b9ff', '#ffa502']

/** The width in points of one line of text at the given size. */
export type Measure = (line: string, size: number) => number

/** A page's size in points, as seen with no rotation of ours applied. */
export type PageSize = { width: number; height: number }

export type Bounds = { left: number; top: number; right: number; bottom: number }

/**
 * A point on the page as it looks after being turned clockwise by
 * `degrees`. A top left corner ends up top right after a quarter turn.
 */
export function rotatePoint([x, y]: Point, degrees: number): Point {
  switch (((degrees % 360) + 360) % 360) {
    case 90:
      return [1 - y, x]
    case 180:
      return [1 - x, 1 - y]
    case 270:
      return [y, 1 - x]
    default:
      return [x, y]
  }
}

/** The opposite of `rotatePoint`: from the page as seen back to how it is stored. */
export const unrotatePoint = (point: Point, degrees: number): Point => rotatePoint(point, 360 - degrees)

export const textLines = (text: string) => text.split('\n')

/** Size of a text mark in points. */
export function textExtent(mark: TextMark, measure: Measure) {
  const lines = textLines(mark.text)
  return {
    width: Math.max(...lines.map((line) => measure(line, mark.size)), 0),
    height: lines.length * LINE_HEIGHT * mark.size,
  }
}

/** Height of a signature in points. */
export const signHeight = (mark: SignMark, page: PageSize) => mark.width * page.width * mark.ratio

/**
 * A signature as the plain strokes it is made of, placed on the page, so
 * that painting it and writing it to the PDF take the same road as a drawing.
 */
export function signStrokes(mark: SignMark, page: PageSize): DrawMark[] {
  const height = signHeight(mark, page) / page.height
  return mark.strokes.map((stroke, i) => ({
    id: `${mark.id}:${i}`,
    kind: 'draw',
    points: stroke.map(([x, y]): Point => [mark.x + x * mark.width, mark.y + y * height]),
    width: mark.ink * mark.width * page.width,
    color: mark.color,
  }))
}

/** The marks with every signature replaced by its strokes. */
export const plainMarks = (marks: Mark[], page: PageSize): (TextMark | DrawMark | ShapeMark)[] =>
  marks.flatMap((m) => (m.kind === 'sign' ? signStrokes(m, page) : [m]))

/** The box around a mark, as fractions of the page. */
export function markBounds(mark: Mark, measure: Measure, page: PageSize): Bounds {
  if (mark.kind === 'text') {
    const { width, height } = textExtent(mark, measure)
    return {
      left: mark.x,
      top: mark.y,
      right: mark.x + width / page.width,
      bottom: mark.y + height / page.height,
    }
  }

  if (mark.kind === 'sign') {
    return {
      left: mark.x,
      top: mark.y,
      right: mark.x + mark.width,
      bottom: mark.y + signHeight(mark, page) / page.height,
    }
  }

  if (mark.kind === 'shape') {
    const pad = mark.shape === 'highlight' || mark.shape === 'redact' ? 0 : mark.width / 2
    return {
      left: Math.min(mark.x1, mark.x2) - pad / page.width,
      top: Math.min(mark.y1, mark.y2) - pad / page.height,
      right: Math.max(mark.x1, mark.x2) + pad / page.width,
      bottom: Math.max(mark.y1, mark.y2) + pad / page.height,
    }
  }

  const xs = mark.points.map((p) => p[0])
  const ys = mark.points.map((p) => p[1])
  const padX = mark.width / 2 / page.width
  const padY = mark.width / 2 / page.height
  return {
    left: Math.min(...xs) - padX,
    top: Math.min(...ys) - padY,
    right: Math.max(...xs) + padX,
    bottom: Math.max(...ys) + padY,
  }
}

// Distance in points from a point to a line segment.
function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lengthSquared = dx * dx + dy * dy
  const t =
    lengthSquared === 0
      ? 0
      : Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSquared))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/**
 * The topmost mark under a point, if any. `slack` is how many points away
 * from a line still counts as touching it, which makes thin strokes
 * possible to grab.
 */
export function markAt(
  marks: Mark[],
  point: Point,
  measure: Measure,
  page: PageSize,
  slack: number,
): Mark | undefined {
  const at: Point = [point[0] * page.width, point[1] * page.height]

  for (const mark of [...marks].reverse()) {
    if (mark.kind === 'shape' && mark.shape !== 'highlight' && mark.shape !== 'redact') {
      // Boxes are grabbed by their outline and arrows by their line, so
      // whatever is inside a box can still be clicked.
      const a: Point = [mark.x1 * page.width, mark.y1 * page.height]
      const b: Point = [mark.x2 * page.width, mark.y2 * page.height]
      const edges: [Point, Point][] =
        mark.shape === 'arrow'
          ? [[a, b]]
          : [
              [a, [b[0], a[1]]],
              [[b[0], a[1]], b],
              [b, [a[0], b[1]]],
              [[a[0], b[1]], a],
            ]
      if (edges.some(([s, e]) => distanceToSegment(at, s, e) <= mark.width / 2 + slack)) return mark
      continue
    }

    if (mark.kind !== 'draw') {
      const b = markBounds(mark, measure, page)
      const reach = slack / 2
      if (
        at[0] >= b.left * page.width - reach &&
        at[0] <= b.right * page.width + reach &&
        at[1] >= b.top * page.height - reach &&
        at[1] <= b.bottom * page.height + reach
      ) {
        return mark
      }
      continue
    }

    const points = mark.points.map((p): Point => [p[0] * page.width, p[1] * page.height])
    const reach = mark.width / 2 + slack
    const hit =
      points.length === 1
        ? Math.hypot(at[0] - points[0][0], at[1] - points[0][1]) <= reach
        : points.some((p, i) => i > 0 && distanceToSegment(at, points[i - 1], p) <= reach)
    if (hit) return mark
  }
  return undefined
}

/** The mark moved by a fraction of the page's width and height. */
export function moveMark<T extends Mark>(mark: T, dx: number, dy: number): T {
  if (mark.kind === 'shape') {
    return { ...mark, x1: mark.x1 + dx, y1: mark.y1 + dy, x2: mark.x2 + dx, y2: mark.y2 + dy } as T
  }
  if (mark.kind !== 'draw') return { ...mark, x: (mark as TextMark | SignMark).x + dx, y: (mark as TextMark | SignMark).y + dy } as T
  return { ...mark, points: mark.points.map(([x, y]): Point => [x + dx, y + dy]) } as T
}

/**
 * Drops points that are closer than `minDistance` (a fraction of the page)
 * to the last one kept, so a stroke drawn with a mouse does not become
 * thousands of tiny segments. The last point is always kept.
 */
export function thinStroke(points: Point[], minDistance: number): Point[] {
  if (points.length < 3) return points
  const kept: Point[] = [points[0]]
  for (const p of points.slice(1, -1)) {
    const last = kept[kept.length - 1]
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDistance) kept.push(p)
  }
  kept.push(points[points.length - 1])
  return kept
}

/** `#rrggbb` as red, green and blue between 0 and 1. */
export function parseColor(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace('#', ''), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** A shape too small to be worth keeping, such as a click that did not drag. */
export const isTiny = (mark: ShapeMark, page: PageSize) =>
  Math.hypot((mark.x2 - mark.x1) * page.width, (mark.y2 - mark.y1) * page.height) < 4

/**
 * The two short strokes that make the head of an arrow, as points. The head
 * scales with the line but never gets smaller than a readable size.
 */
export function arrowHead(mark: ShapeMark, page: PageSize): [Point, Point] {
  const tip: Point = [mark.x2 * page.width, mark.y2 * page.height]
  const angle = Math.atan2(tip[1] - mark.y1 * page.height, tip[0] - mark.x1 * page.width)
  const length = Math.max(10, mark.width * 4)
  const spread = Math.PI / 7
  const side = (turn: number): Point => [
    (tip[0] - length * Math.cos(angle + turn)) / page.width,
    (tip[1] - length * Math.sin(angle + turn)) / page.height,
  ]
  return [side(spread), side(-spread)]
}

export const isBlank = (mark: Mark) => mark.kind === 'text' && mark.text.trim() === ''

export const isDrawMark = (mark: Mark): mark is DrawMark => mark.kind === 'draw'

/** Characters in the text marks that the PDF font cannot draw. */
export function unsupportedInMarks(marks: Mark[]): string[] {
  // Line breaks split the text into lines and are never drawn themselves.
  const text = marks.flatMap((m) => (m.kind === 'text' ? [m.text] : [])).join('')
  return unsupportedCharacters(text.replace(/\n/g, ''))
}
