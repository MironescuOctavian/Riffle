import type { Range } from './search'
import { getOpenDocument } from './pdfjs'

/**
 * One piece of text on a page, as pdf.js reports it: a word, a line or a
 * few words, depending on how the PDF was made. The box is a baseline
 * start point and two vectors (along the text and up from it), all as
 * fractions of the page as the PDF shows it, from its top left. That is
 * the same frame marks use, so the same code can place both.
 */
export type Run = {
  // The part of `PageText.text` this run supplies.
  start: number
  end: number
  x: number
  y: number
  along: [number, number]
  up: [number, number]
}

export type PageText = { text: string; runs: Run[] }

export type Rect = { left: number; top: number; right: number; bottom: number }

// What is needed of pdf.js, so tests can stand in for it.
type Item = { str: string; transform: number[]; width: number; height: number; hasEOL: boolean }
type Content = { items: ReadonlyArray<object> }
type Viewport = {
  width: number
  height: number
  convertToViewportPoint: (x: number, y: number) => number[]
}

// Letters hang below the baseline, so the box goes a little lower.
const DESCENT = 0.22

const isItem = (item: object): item is Item => 'str' in item && 'transform' in item

export function buildPageText(content: Content, viewport: Viewport): PageText {
  let text = ''
  const runs: Run[] = []

  const to = (x: number, y: number): [number, number] => {
    const [px, py] = viewport.convertToViewportPoint(x, y)
    return [px / viewport.width, py / viewport.height]
  }

  for (const item of content.items) {
    if (!isItem(item)) continue
    const start = text.length
    text += item.str
    if (item.hasEOL) text += '\n'
    if (item.str.length === 0) continue

    const [a, b, c, d, e, f] = item.transform
    // Unit vectors along the text and up from the baseline, in page space.
    const along = Math.hypot(a, b) || 1
    const upLength = Math.hypot(c, d) || 1
    const ux = c / upLength
    const uy = d / upLength
    const height = item.height || upLength
    const depth = height * DESCENT

    const o = to(e - ux * depth, f - uy * depth)
    const end = to(e - ux * depth + (a / along) * item.width, f - uy * depth + (b / along) * item.width)
    const top = to(e - ux * depth + ux * (height + depth), f - uy * depth + uy * (height + depth))

    runs.push({
      start,
      end: start + item.str.length,
      x: o[0],
      y: o[1],
      along: [end[0] - o[0], end[1] - o[1]],
      up: [top[0] - o[0], top[1] - o[1]],
    })
  }

  return { text, runs }
}

/**
 * Boxes around the given ranges of the page's text, as fractions of the page.
 * `measure` gives the width of a piece of text, which places a match inside
 * a run; without it every letter is taken to be as wide as the next.
 */
export function matchRects(
  page: PageText,
  ranges: Range[],
  measure: (text: string) => number = (text) => text.length,
): Rect[] {
  const rects: Rect[] = []
  for (const range of ranges) {
    for (const run of page.runs) {
      const start = Math.max(range.start, run.start)
      const end = Math.min(range.end, run.end)
      if (start >= end) continue

      const whole = page.text.slice(run.start, run.end)
      const total = measure(whole) || 1
      const from = measure(whole.slice(0, start - run.start)) / total
      const to = measure(whole.slice(0, end - run.start)) / total
      const corners = [
        [from, 0],
        [to, 0],
        [from, 1],
        [to, 1],
      ].map(([t, u]) => [
        run.x + run.along[0] * t + run.up[0] * u,
        run.y + run.along[1] * t + run.up[1] * u,
      ])
      rects.push({
        left: Math.min(...corners.map((p) => p[0])),
        top: Math.min(...corners.map((p) => p[1])),
        right: Math.max(...corners.map((p) => p[0])),
        bottom: Math.max(...corners.map((p) => p[1])),
      })
    }
  }
  return rects
}

// Reading the text of a page is cheap, but searching touches every page on
// each keystroke, so it is read once and kept.
const cache = new Map<string, Promise<PageText>>()

/** Forgets what was read of a source, after its file has changed. */
export function forgetPageText(sourceId: string) {
  for (const key of [...cache.keys()]) if (key.startsWith(`${sourceId}:`)) cache.delete(key)
}

/** The text of one page of a source, read once. */
export function getPageText(sourceId: string, pageIndex: number): Promise<PageText> {
  const key = `${sourceId}:${pageIndex}`
  let found = cache.get(key)
  if (!found) {
    found = (async () => {
      const doc = await getOpenDocument(sourceId)
      const page = await doc.getPage(pageIndex + 1)
      return buildPageText(await page.getTextContent(), page.getViewport({ scale: 1 }))
    })()
    // A failed read should be tried again next time, not remembered.
    found.catch(() => cache.delete(key))
    cache.set(key, found)
  }
  return found
}
