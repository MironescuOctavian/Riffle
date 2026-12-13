import { describe, expect, it } from 'vitest'
import type { Crop } from '../store/types'
import {
  MIN_SIZE,
  NO_CROP,
  cropBox,
  dragCrop,
  isCropped,
  rotateCrop,
  tidyCrop,
  unrotateCrop,
} from './crop'

const crop: Crop = { left: 0.1, top: 0.2, right: 0.3, bottom: 0.4 }

describe('rotateCrop', () => {
  it('moves each edge round with the page', () => {
    expect(rotateCrop(crop, 90)).toEqual({ top: 0.1, right: 0.2, bottom: 0.3, left: 0.4 })
    expect(rotateCrop(crop, 180)).toEqual({ top: 0.4, right: 0.1, bottom: 0.2, left: 0.3 })
    expect(rotateCrop(crop, 270)).toEqual({ left: 0.2, top: 0.3, right: 0.4, bottom: 0.1 })
    expect(rotateCrop(crop, 0)).toEqual(crop)
  })

  it('is undone by turning the rest of the way round', () => {
    for (const turn of [0, 90, 180, 270]) {
      expect(rotateCrop(rotateCrop(crop, turn), 360 - turn)).toEqual(crop)
      expect(unrotateCrop(rotateCrop(crop, turn), turn)).toEqual(crop)
    }
  })

  it('accepts angles outside 0 to 360', () => {
    expect(rotateCrop(crop, -90)).toEqual(rotateCrop(crop, 270))
    expect(rotateCrop(crop, 450)).toEqual(rotateCrop(crop, 90))
  })
})

describe('isCropped and tidyCrop', () => {
  it('treats no crop and hair-thin crops as nothing', () => {
    expect(isCropped(undefined)).toBe(false)
    expect(isCropped(NO_CROP)).toBe(false)
    expect(isCropped({ ...NO_CROP, left: 0.001 })).toBe(false)
    expect(isCropped({ ...NO_CROP, left: 0.01 })).toBe(true)
    expect(tidyCrop(NO_CROP)).toBeUndefined()
    expect(tidyCrop(crop)).toEqual(crop)
  })
})

describe('dragCrop', () => {
  const full = NO_CROP

  it('moves one edge', () => {
    expect(dragCrop(full, 'w', 0.2, 0.5)).toEqual({ ...full, left: 0.2 })
    expect(dragCrop(full, 'e', -0.25, 0)).toEqual({ ...full, right: 0.25 })
    expect(dragCrop(full, 'n', 0, 0.1)).toEqual({ ...full, top: 0.1 })
    expect(dragCrop(full, 's', 0, -0.15)).toEqual({ ...full, bottom: 0.15 })
  })

  it('moves two edges from a corner', () => {
    expect(dragCrop(full, 'se', -0.1, -0.2)).toEqual({ ...full, right: 0.1, bottom: 0.2 })
    expect(dragCrop(full, 'nw', 0.1, 0.2)).toEqual({ ...full, left: 0.1, top: 0.2 })
  })

  it('does not let an edge leave the page or cross the opposite one', () => {
    expect(dragCrop(full, 'w', -0.5, 0).left).toBe(0)
    expect(dragCrop(full, 'w', 2, 0).left).toBeCloseTo(1 - MIN_SIZE)
    const squeezed = dragCrop({ ...full, right: 0.5 }, 'w', 2, 0)
    expect(squeezed.left).toBeCloseTo(0.5 - MIN_SIZE)
  })

  it('slides the whole crop without resizing it', () => {
    const start: Crop = { left: 0.1, top: 0.1, right: 0.5, bottom: 0.5 }
    const moved = dragCrop(start, 'move', 0.2, 0.1)
    expect(moved.left).toBeCloseTo(0.3)
    expect(moved.top).toBeCloseTo(0.2)
    expect(moved.right).toBeCloseTo(0.3)
    expect(moved.bottom).toBeCloseTo(0.4)
  })

  it('stops a sliding crop at the edge of the page', () => {
    const start: Crop = { left: 0.1, top: 0.1, right: 0.2, bottom: 0.2 }
    const moved = dragCrop(start, 'move', 5, -5)
    expect(moved.right).toBe(0)
    expect(moved.left).toBeCloseTo(0.3)
    expect(moved.top).toBe(0)
    expect(moved.bottom).toBeCloseTo(0.3)
  })
})

describe('cropBox', () => {
  const box = { x: 0, y: 0, width: 300, height: 200 }

  it('cuts from the edges, with the origin at the bottom left', () => {
    const out = cropBox({ left: 0.1, top: 0.25, right: 0.2, bottom: 0.5 }, 0, box)
    expect(out.x).toBeCloseTo(30)
    expect(out.width).toBeCloseTo(210)
    // 50% off the bottom lifts the box, 25% off the top lowers its ceiling.
    expect(out.y).toBeCloseTo(100)
    expect(out.height).toBeCloseTo(50)
  })

  it('starts from wherever the page box starts', () => {
    const out = cropBox({ ...NO_CROP, left: 0.1, bottom: 0.1 }, 0, { x: 10, y: 20, width: 300, height: 200 })
    expect(out.x).toBeCloseTo(40)
    expect(out.y).toBeCloseTo(40)
  })

  it('reads the crop on a page the PDF itself turns', () => {
    // On a page the PDF turns 90 degrees clockwise, the left edge as seen is
    // the bottom edge of the page in its own coordinates.
    const out = cropBox({ ...NO_CROP, left: 0.1 }, 90, box)
    expect(out.y).toBeCloseTo(20)
    expect(out.height).toBeCloseTo(180)
    expect(out.x).toBe(0)
    expect(out.width).toBe(300)
  })

  it('leaves a page alone when nothing is cut', () => {
    expect(cropBox(NO_CROP, 270, box)).toEqual(box)
  })
})
