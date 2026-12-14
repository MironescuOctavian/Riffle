import { describe, expect, it } from 'vitest'
import type { DrawMark, ShapeMark, SignMark, TextMark } from '../store/types'
import {
  arrowHead,
  isTiny,
  markAt,
  markBounds,
  moveMark,
  plainMarks,
  signHeight,
  signStrokes,
  parseColor,
  rotatePoint,
  textExtent,
  thinStroke,
  unrotatePoint,
  type Point,
} from './marks'

// Every character is 0.5 of the font size wide, which keeps the sums easy.
const measure = (line: string, size: number) => line.length * size * 0.5
const page = { width: 600, height: 800 }

const text = (patch: Partial<TextMark> = {}): TextMark => ({
  id: 't',
  kind: 'text',
  x: 0.1,
  y: 0.2,
  text: 'hello',
  size: 20,
  color: '#111111',
  ...patch,
})

const stroke = (points: Point[], patch: Partial<DrawMark> = {}): DrawMark => ({
  id: 'd',
  kind: 'draw',
  points,
  width: 4,
  color: '#d93025',
  ...patch,
})

describe('rotatePoint', () => {
  it('moves a point round with the page', () => {
    expect(rotatePoint([0, 0], 90)).toEqual([1, 0])
    expect(rotatePoint([0.25, 0.5], 90)).toEqual([0.5, 0.25])
    expect(rotatePoint([0.25, 0.5], 180)).toEqual([0.75, 0.5])
    expect(rotatePoint([0.25, 0.5], 270)).toEqual([0.5, 0.75])
    expect(rotatePoint([0.25, 0.5], 0)).toEqual([0.25, 0.5])
  })

  it('is undone by unrotatePoint for every turn', () => {
    for (const turn of [0, 90, 180, 270]) {
      const back = unrotatePoint(rotatePoint([0.3, 0.7], turn), turn)
      expect(back[0]).toBeCloseTo(0.3)
      expect(back[1]).toBeCloseTo(0.7)
    }
  })
})

describe('textExtent and markBounds', () => {
  it('measures the longest line and counts the lines', () => {
    expect(textExtent(text({ text: 'ab\nabcd' }), measure)).toEqual({ width: 40, height: 2 * 1.2 * 20 })
  })

  it('bounds text from its top left corner', () => {
    const b = markBounds(text(), measure, page)
    expect(b.left).toBeCloseTo(0.1)
    expect(b.top).toBeCloseTo(0.2)
    expect(b.right).toBeCloseTo(0.1 + 50 / 600)
    expect(b.bottom).toBeCloseTo(0.2 + 24 / 800)
  })

  it('bounds a stroke with room for its thickness', () => {
    const b = markBounds(stroke([[0.2, 0.2], [0.4, 0.5]], { width: 10 }), measure, page)
    expect(b.left).toBeCloseTo(0.2 - 5 / 600)
    expect(b.bottom).toBeCloseTo(0.5 + 5 / 800)
  })
})

describe('markAt', () => {
  const marks = [
    stroke([[0.1, 0.5], [0.9, 0.5]], { id: 'line' }),
    text({ id: 'label', x: 0.4, y: 0.4 }),
  ]

  it('finds text by its box', () => {
    expect(markAt(marks, [0.42, 0.41], measure, page, 0)?.id).toBe('label')
  })

  it('finds a stroke within its thickness plus the slack', () => {
    // 0.4 * 800 = 320, the line is at 400. 10 points off is within 2 + 12.
    expect(markAt(marks, [0.2, 0.5 + 10 / 800], measure, page, 12)?.id).toBe('line')
    expect(markAt(marks, [0.2, 0.5 + 40 / 800], measure, page, 12)).toBeUndefined()
  })

  it('prefers the mark that was added last when they overlap', () => {
    const top = text({ id: 'top', x: 0.1, y: 0.49 })
    expect(markAt([marks[0], top], [0.12, 0.5], measure, page, 4)?.id).toBe('top')
  })

  it('finds a stroke that is a single dot', () => {
    const dot = stroke([[0.5, 0.5]], { id: 'dot', width: 10 })
    expect(markAt([dot], [0.5, 0.5], measure, page, 0)?.id).toBe('dot')
    expect(markAt([dot], [0.6, 0.5], measure, page, 0)).toBeUndefined()
  })

  it('returns nothing on empty space', () => {
    expect(markAt(marks, [0.05, 0.05], measure, page, 4)).toBeUndefined()
    expect(markAt([], [0.5, 0.5], measure, page, 4)).toBeUndefined()
  })
})

describe('moveMark', () => {
  it('shifts text and every point of a stroke', () => {
    expect(moveMark(text(), 0.1, -0.1)).toMatchObject({ x: 0.2, y: expect.closeTo(0.1) })
    const moved = moveMark(stroke([[0.1, 0.1], [0.2, 0.3]]), 0.5, 0.25)
    expect(moved.points).toEqual([[0.6, 0.35], [0.7, 0.55]])
  })

  it('does not change the original', () => {
    const original = stroke([[0.1, 0.1]])
    moveMark(original, 1, 1)
    expect(original.points).toEqual([[0.1, 0.1]])
  })
})

describe('thinStroke', () => {
  it('drops points that are too close but keeps the ends', () => {
    const points: Point[] = [[0, 0], [0.001, 0], [0.002, 0], [0.05, 0], [0.051, 0], [0.1, 0]]
    expect(thinStroke(points, 0.02)).toEqual([[0, 0], [0.05, 0], [0.1, 0]])
  })

  it('leaves very short strokes alone', () => {
    expect(thinStroke([[0, 0]], 0.1)).toEqual([[0, 0]])
    expect(thinStroke([[0, 0], [0.001, 0]], 0.1)).toEqual([[0, 0], [0.001, 0]])
  })
})

describe('parseColor', () => {
  it('reads a hex colour as red, green and blue', () => {
    expect(parseColor('#ff0000')).toEqual([1, 0, 0])
    expect(parseColor('#000000')).toEqual([0, 0, 0])
    const [r, g, b] = parseColor('#1a73e8')
    expect(r).toBeCloseTo(26 / 255)
    expect(g).toBeCloseTo(115 / 255)
    expect(b).toBeCloseTo(232 / 255)
  })
})

describe('signatures', () => {
  const sign: SignMark = {
    id: 's',
    kind: 'sign',
    x: 0.1,
    y: 0.2,
    width: 0.5,
    ratio: 0.25,
    strokes: [[[0, 0], [1, 1]], [[0.5, 0.5]]],
    ink: 0.02,
    color: '#111111',
  }

  it('measures a box from its width and ratio', () => {
    // 0.5 * 600 = 300 wide, 75 tall, which is 75/800 of the page's height.
    expect(signHeight(sign, page)).toBe(75)
    const b = markBounds(sign, measure, page)
    expect(b.left).toBeCloseTo(0.1)
    expect(b.right).toBeCloseTo(0.6)
    expect(b.bottom).toBeCloseTo(0.2 + 75 / 800)
  })

  it('becomes plain strokes on the page', () => {
    const [first, dot] = signStrokes(sign, page)
    expect(first.points[0]).toEqual([0.1, 0.2])
    expect(first.points[1][0]).toBeCloseTo(0.6)
    expect(first.points[1][1]).toBeCloseTo(0.2 + 75 / 800)
    // 0.02 of 300 points.
    expect(first.width).toBeCloseTo(6)
    expect(dot.points).toHaveLength(1)
    expect(plainMarks([text(), sign], page)).toHaveLength(3)
  })

  it('is grabbed anywhere inside its box and moves as a whole', () => {
    expect(markAt([sign], [0.3, 0.22], measure, page, 0)?.id).toBe('s')
    expect(markAt([sign], [0.3, 0.5], measure, page, 0)).toBeUndefined()
    expect(moveMark(sign, 0.1, 0.1)).toMatchObject({ x: 0.2, y: expect.closeTo(0.3) })
  })
})

describe('shapes', () => {
  const shape = (patch: Partial<ShapeMark> = {}): ShapeMark => ({
    id: 's',
    kind: 'shape',
    shape: 'box',
    x1: 0.2,
    y1: 0.2,
    x2: 0.6,
    y2: 0.5,
    width: 4,
    color: '#d93025',
    ...patch,
  })

  it('bounds a shape dragged in any direction', () => {
    const backwards = shape({ x1: 0.6, y1: 0.5, x2: 0.2, y2: 0.2, shape: 'highlight' })
    expect(markBounds(backwards, measure, page)).toEqual({ left: 0.2, top: 0.2, right: 0.6, bottom: 0.5 })
  })

  it('adds half the line to the bounds of a box but not of a highlight', () => {
    const box = markBounds(shape(), measure, page)
    expect(box.left).toBeCloseTo(0.2 - 2 / 600)
    expect(box.bottom).toBeCloseTo(0.5 + 2 / 800)
  })

  it('moves both ends together', () => {
    const moved = moveMark(shape(), 0.1, -0.1)
    expect([moved.x1, moved.y1, moved.x2, moved.y2]).toEqual([0.30000000000000004, 0.1, 0.7, 0.4])
  })

  it('grabs a box by its outline and lets clicks through the inside', () => {
    const marks = [shape()]
    // On the left edge, then well inside.
    expect(markAt(marks, [0.2, 0.35], measure, page, 4)).toBe(marks[0])
    expect(markAt(marks, [0.4, 0.35], measure, page, 4)).toBeUndefined()
  })

  it('grabs a highlight anywhere inside it', () => {
    const marks = [shape({ shape: 'highlight' })]
    expect(markAt(marks, [0.4, 0.35], measure, page, 4)).toBe(marks[0])
    expect(markAt(marks, [0.9, 0.9], measure, page, 4)).toBeUndefined()
  })

  it('grabs a redaction anywhere inside it, like a highlight', () => {
    const marks = [shape({ shape: 'redact' })]
    expect(markAt(marks, [0.4, 0.35], measure, page, 4)).toBe(marks[0])
    expect(markAt(marks, [0.9, 0.9], measure, page, 4)).toBeUndefined()
  })

  it('grabs an arrow along its line', () => {
    const marks = [shape({ shape: 'arrow', x1: 0.1, y1: 0.1, x2: 0.5, y2: 0.1 })]
    expect(markAt(marks, [0.3, 0.1], measure, page, 4)).toBe(marks[0])
    expect(markAt(marks, [0.3, 0.3], measure, page, 4)).toBeUndefined()
  })

  it('calls a click without a drag too small to keep', () => {
    expect(isTiny(shape({ x2: 0.2, y2: 0.2 }), page)).toBe(true)
    expect(isTiny(shape(), page)).toBe(false)
  })

  it('puts the two barbs of an arrow head behind the tip, either side of the line', () => {
    // An arrow pointing right: both barbs are left of the tip, one above and one below.
    const arrow = shape({ shape: 'arrow', x1: 0.1, y1: 0.5, x2: 0.5, y2: 0.5 })
    const [a, b] = arrowHead(arrow, page)
    expect(a[0]).toBeLessThan(0.5)
    expect(b[0]).toBeLessThan(0.5)
    expect(a[0]).toBeCloseTo(b[0])
    expect(a[1] - 0.5).toBeCloseTo(-(b[1] - 0.5))
    expect(a[1]).not.toBeCloseTo(0.5)
  })
})
