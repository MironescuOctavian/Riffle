import { describe, expect, it } from 'vitest'
import { imageFileNames, renderScale } from './exportImages'

describe('renderScale', () => {
  it('turns dpi into a scale over PDF points', () => {
    expect(renderScale(595, 842, 72)).toBe(1)
    expect(renderScale(595, 842, 144)).toBe(2)
    expect(renderScale(595, 842, 300)).toBeCloseTo(300 / 72)
  })

  it('renders huge pages smaller instead of exceeding the canvas limit', () => {
    // A 3000 point wide poster at 300 dpi would be 12500 px across.
    const scale = renderScale(3000, 2000, 300)
    expect(scale * 3000).toBeLessThanOrEqual(8000)
    expect(scale).toBeLessThan(300 / 72)
  })
})

describe('imageFileNames', () => {
  it('pads numbers so they sort in page order', () => {
    expect(imageFileNames('report', [1, 2, 10], 12, 'png')).toEqual([
      'report-page-01.png',
      'report-page-02.png',
      'report-page-10.png',
    ])
  })

  it('numbers by position in the document even for a subset', () => {
    expect(imageFileNames('r', [4, 7], 9, 'jpeg')).toEqual(['r-page-4.jpg', 'r-page-7.jpg'])
  })
})
