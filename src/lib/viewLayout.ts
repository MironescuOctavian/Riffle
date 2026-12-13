import { rotatePoint, unrotatePoint, type Bounds, type PageSize, type Point } from './marks'
import type { Placement } from './pageView'

/**
 * How the page sits in the full size view, which is what turns positions on
 * screen into positions on the page and back.
 */
export type Layout = {
  place: Placement
  // The part of the displayed page that is on screen, as fractions of it.
  region: { left: number; top: number; width: number; height: number }
  // Screen pixels per point.
  fit: number
  // The page as stored, before our rotation, in points.
  page: PageSize
}

type Box = { left: number; top: number; width: number; height: number }

/**
 * A point on the screen as a fraction of the page as stored. `box` is where
 * the page is drawn on screen.
 */
export function pointOnPage(layout: Layout, box: Box, at: { clientX: number; clientY: number }): Point {
  const { region, place } = layout
  const shown: Point = [
    region.left + ((at.clientX - box.left) / box.width) * region.width,
    region.top + ((at.clientY - box.top) / box.height) * region.height,
  ]
  return unrotatePoint(shown, place.rotation)
}

/** A point on the stored page as percentages of the box it is drawn in. */
export function pointInFrame(layout: Layout, point: Point): { left: number; top: number } {
  const { region, place } = layout
  const [x, y] = rotatePoint(point, place.rotation)
  return {
    left: ((x - region.left) / region.width) * 100,
    top: ((y - region.top) / region.height) * 100,
  }
}

/** The box around a rectangle of the stored page, as percentages of the frame. */
export function boxInFrame(layout: Layout, area: Bounds) {
  const a = pointInFrame(layout, [area.left, area.top])
  const b = pointInFrame(layout, [area.right, area.bottom])
  const c = pointInFrame(layout, [area.right, area.top])
  const d = pointInFrame(layout, [area.left, area.bottom])
  const xs = [a.left, b.left, c.left, d.left]
  const ys = [a.top, b.top, c.top, d.top]
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  }
}
