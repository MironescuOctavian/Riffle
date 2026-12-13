import type { Crop } from '../store/types'
import type { Box } from './stamp'

export const NO_CROP: Crop = { left: 0, top: 0, right: 0, bottom: 0 }

// A crop may not shrink a page below this fraction of its width or height.
export const MIN_SIZE = 0.05

// Anything smaller than this is the same as no crop.
const NEGLIGIBLE = 0.002

export function isCropped(crop: Crop | undefined): crop is Crop {
  return (
    crop !== undefined &&
    (crop.left > NEGLIGIBLE ||
      crop.top > NEGLIGIBLE ||
      crop.right > NEGLIGIBLE ||
      crop.bottom > NEGLIGIBLE)
  )
}

/** The crop to store: nothing at all when no edge is actually cut. */
export function tidyCrop(crop: Crop): Crop | undefined {
  return isCropped(crop) ? crop : undefined
}

/**
 * The same crop seen on a page turned clockwise by `degrees`. The edge that
 * was on the left is on top after a quarter turn, and so on round.
 */
export function rotateCrop(crop: Crop, degrees: number): Crop {
  switch (((degrees % 360) + 360) % 360) {
    case 90:
      return { top: crop.left, right: crop.top, bottom: crop.right, left: crop.bottom }
    case 180:
      return { top: crop.bottom, right: crop.left, bottom: crop.top, left: crop.right }
    case 270:
      return { left: crop.top, top: crop.right, right: crop.bottom, bottom: crop.left }
    default:
      return crop
  }
}

/** Turns a crop made on the displayed page back into the stored form. */
export function unrotateCrop(crop: Crop, rotation: number): Crop {
  return rotateCrop(crop, 360 - rotation)
}

export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'move'

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/**
 * The crop after dragging a handle by `dx` and `dy`, which are fractions of
 * the page's width and height. An edge cannot cross the opposite one, and
 * the crop cannot leave the page.
 */
export function dragCrop(start: Crop, handle: Handle, dx: number, dy: number): Crop {
  if (handle === 'move') {
    const x = clamp(dx, -start.left, start.right)
    const y = clamp(dy, -start.top, start.bottom)
    return {
      left: start.left + x,
      right: start.right - x,
      top: start.top + y,
      bottom: start.bottom - y,
    }
  }

  const next = { ...start }
  if (handle.includes('w')) next.left = clamp(start.left + dx, 0, 1 - start.right - MIN_SIZE)
  if (handle.includes('e')) next.right = clamp(start.right - dx, 0, 1 - start.left - MIN_SIZE)
  if (handle.includes('n')) next.top = clamp(start.top + dy, 0, 1 - start.bottom - MIN_SIZE)
  if (handle.includes('s')) next.bottom = clamp(start.bottom - dy, 0, 1 - start.top - MIN_SIZE)
  return next
}

/**
 * The crop box to write into a PDF page. `box` is the page's visible area in
 * its own coordinates and `intrinsic` the rotation the PDF already carries,
 * which turns the page that the stored crop was measured on.
 */
export function cropBox(crop: Crop, intrinsic: number, box: Box): Box {
  const inset = unrotateCrop(crop, intrinsic)
  return {
    x: box.x + inset.left * box.width,
    y: box.y + inset.bottom * box.height,
    width: box.width * (1 - inset.left - inset.right),
    height: box.height * (1 - inset.top - inset.bottom),
  }
}
