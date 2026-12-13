import { describe, expect, it } from 'vitest'
import { boxInFrame, pointInFrame, pointOnPage, type Layout } from './viewLayout'

const layout = (rotation: number, region = { left: 0, top: 0, width: 1, height: 1 }): Layout => ({
  place: { rotation, width: 200, height: 400, originX: 0, originY: 0, scale: 1 },
  region,
  fit: 1,
  page: { width: 200, height: 400 },
})

// The page is drawn in a 200 by 400 box whose top left is at (10, 20).
const box = { left: 10, top: 20, width: 200, height: 400 }

describe('pointOnPage', () => {
  it('reads a click as a fraction of the page', () => {
    expect(pointOnPage(layout(0), box, { clientX: 110, clientY: 120 })).toEqual([0.5, 0.25])
  })

  it('undoes our rotation, so a mark lands where it is stored', () => {
    // Clicking the top left of a page turned a quarter is its stored bottom left.
    const [x, y] = pointOnPage(layout(90), box, { clientX: 10, clientY: 20 })
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(1)
  })

  it('counts from the visible part when the page is cropped', () => {
    const cropped = layout(0, { left: 0.5, top: 0, width: 0.5, height: 1 })
    expect(pointOnPage(cropped, box, { clientX: 10, clientY: 20 })[0]).toBeCloseTo(0.5)
    expect(pointOnPage(cropped, box, { clientX: 210, clientY: 20 })[0]).toBeCloseTo(1)
  })
})

describe('pointInFrame', () => {
  it('is the opposite of pointOnPage', () => {
    for (const turn of [0, 90, 180, 270]) {
      const l = layout(turn, { left: 0.1, top: 0.2, width: 0.6, height: 0.7 })
      const stored = pointOnPage(l, box, { clientX: 70, clientY: 220 })
      const { left, top } = pointInFrame(l, stored)
      expect(left).toBeCloseTo(((70 - 10) / 200) * 100)
      expect(top).toBeCloseTo(((220 - 20) / 400) * 100)
    }
  })
})

describe('boxInFrame', () => {
  it('turns a stored rectangle into a box on screen', () => {
    const b = boxInFrame(layout(0), { left: 0.25, top: 0.5, right: 0.75, bottom: 1 })
    expect(b).toEqual({ left: 25, top: 50, width: 50, height: 50 })
  })

  it('swaps width and height for a quarter turn', () => {
    const b = boxInFrame(layout(90), { left: 0, top: 0, right: 0.5, bottom: 0.25 })
    expect(b.width).toBeCloseTo(25)
    expect(b.height).toBeCloseTo(50)
    expect(b.left).toBeCloseTo(75)
  })
})
