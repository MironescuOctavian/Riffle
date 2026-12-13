import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { A4 } from './blank'
import { fitImage, imageToPdf } from './imagePdf'

// A 1x1 PNG.
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
)

describe('fitImage', () => {
  it('uses a portrait page for a tall image and a landscape one for a wide image', () => {
    expect(fitImage(1000, 2000).page).toEqual({ width: A4.width, height: A4.height })
    expect(fitImage(2000, 1000).page).toEqual({ width: A4.height, height: A4.width })
  })

  it('shrinks a large image to fit inside the margin, keeping its shape', () => {
    const box = fitImage(4000, 3000)
    expect(box.width / box.height).toBeCloseTo(4 / 3, 5)
    expect(box.x).toBeGreaterThanOrEqual(24 - 1e-9)
    expect(box.y).toBeGreaterThanOrEqual(24 - 1e-9)
    expect(box.x + box.width).toBeLessThanOrEqual(box.page.width - 24 + 1e-9)
    expect(box.y + box.height).toBeLessThanOrEqual(box.page.height - 24 + 1e-9)
  })

  it('does not enlarge a small image, and centres it', () => {
    const box = fitImage(100, 50)
    expect(box.width).toBe(100)
    expect(box.height).toBe(50)
    expect(box.x).toBeCloseTo((box.page.width - 100) / 2)
    expect(box.y).toBeCloseTo((box.page.height - 50) / 2)
  })
})

describe('imageToPdf', () => {
  it('makes a one-page PDF from a PNG', async () => {
    const file = new File([PNG], 'dot.png', { type: 'image/png' })
    const doc = await PDFDocument.load(await imageToPdf(file))

    expect(doc.getPageCount()).toBe(1)
    // A 1x1 image is "wide enough" to be neither, so it gets a portrait page.
    expect(doc.getPage(0).getWidth()).toBeCloseTo(A4.width, 1)
    expect(doc.getPage(0).getHeight()).toBeCloseTo(A4.height, 1)
  })
})
