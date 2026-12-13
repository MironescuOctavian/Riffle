import { describe, expect, it } from 'vitest'
import { buildPageText, matchRects } from './pageText'

// A page 200 wide and 100 tall. pdf.js puts the origin bottom left and the
// viewport has it top left.
const viewport = {
  width: 200,
  height: 100,
  convertToViewportPoint: (x: number, y: number) => [x, 100 - y],
}

const item = (str: string, x: number, y: number, width: number, hasEOL = false) => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  width,
  height: 10,
  hasEOL,
})

describe('buildPageText', () => {
  it('joins the pieces and breaks the line where the file says so', () => {
    const page = buildPageText(
      { items: [item('Hello ', 10, 80, 30), item('world', 40, 80, 25, true), item('Next', 10, 60, 20)] },
      viewport,
    )
    expect(page.text).toBe('Hello world\nNext')
    expect(page.runs.map((r) => [r.start, r.end])).toEqual([[0, 6], [6, 11], [12, 16]])
  })

  it('skips things that are not text and empty pieces', () => {
    const page = buildPageText(
      { items: [{ type: 'beginMarkedContent' }, item('', 0, 0, 0), item('a', 0, 0, 5)] },
      viewport,
    )
    expect(page.text).toBe('a')
    expect(page.runs).toHaveLength(1)
  })

  it('records where the text is as fractions of the page from the top', () => {
    const [run] = buildPageText({ items: [item('abc', 20, 50, 40)] }, viewport).runs
    // 0.22 * 10 below the baseline, so the box starts at y = 47.8 up.
    expect(run.x).toBeCloseTo(20 / 200)
    expect(run.y).toBeCloseTo((100 - 47.8) / 100)
    expect(run.along[0]).toBeCloseTo(40 / 200)
    expect(run.along[1]).toBeCloseTo(0)
    expect(run.up[1]).toBeCloseTo((-12.2) / 100)
  })
})

describe('matchRects', () => {
  const page = buildPageText({ items: [item('abcdefghij', 20, 50, 100)] }, viewport)

  it('covers just the letters that matched', () => {
    // Characters 2 to 5 of 10, along a run 100 wide that starts at x = 20.
    const [rect] = matchRects(page, [{ start: 2, end: 5 }])
    expect(rect.left).toBeCloseTo((20 + 20) / 200)
    expect(rect.right).toBeCloseTo((20 + 50) / 200)
    expect(rect.top).toBeCloseTo((100 - 60) / 100)
    expect(rect.bottom).toBeCloseTo((100 - 47.8) / 100)
  })

  it('places a match by the width of the letters before it when it can', () => {
    // In this font an i is 1 wide and everything else 3.
    const measure = (s: string) => [...s].reduce((sum, ch) => sum + (ch === 'i' ? 1 : 3), 0)
    const word = buildPageText({ items: [item('iiabc', 0, 50, 100)] }, viewport)
    // Before 'abc' come 2 narrow letters, 2 of 11 units, not 2 of 5 letters.
    const [rect] = matchRects(word, [{ start: 2, end: 5 }], measure)
    expect(rect.left).toBeCloseTo(100 * (2 / 11) / 200)
    expect(rect.right).toBeCloseTo(100 / 200)
  })

  it('makes one box for each piece a match runs through', () => {
    const two = buildPageText(
      { items: [item('abc', 10, 50, 30), item('def', 40, 50, 30)] },
      viewport,
    )
    expect(matchRects(two, [{ start: 1, end: 5 }])).toHaveLength(2)
  })

  it('gives nothing for a range outside the text', () => {
    expect(matchRects(page, [{ start: 50, end: 60 }])).toEqual([])
  })

  it('follows text that runs up the page', () => {
    const sideways = buildPageText(
      { items: [{ str: 'abcd', transform: [0, 10, -10, 0, 50, 20], width: 40, height: 10, hasEOL: false }] },
      viewport,
    )
    const [rect] = matchRects(sideways, [{ start: 0, end: 2 }])
    // Runs upward from y = 20, so on screen it covers y 60 to 80, and the
    // letters point left, so the box is 10 or so wide.
    expect(rect.top).toBeCloseTo((100 - 40) / 100)
    expect(rect.bottom).toBeCloseTo((100 - 20) / 100)
    expect(rect.right - rect.left).toBeCloseTo(12.2 / 200)
  })
})
