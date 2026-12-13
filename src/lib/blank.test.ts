import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { A4, makeBlankPdf } from './blank'

describe('makeBlankPdf', () => {
  it('makes a single A4 page', async () => {
    const doc = await PDFDocument.load(await makeBlankPdf())
    expect(doc.getPageCount()).toBe(1)

    const page = doc.getPage(0)
    expect(page.getWidth()).toBeCloseTo(A4.width, 1)
    expect(page.getHeight()).toBeCloseTo(A4.height, 1)
  })
})
