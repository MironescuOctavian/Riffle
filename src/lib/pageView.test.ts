import { describe, expect, it } from 'vitest'
import type { PageItem } from '../store/types'
import { describePage } from './pageView'

// A page 300 wide and 200 tall, optionally turned by the PDF itself. Only
// the part of pdf.js that describePage touches is imitated.
const fakePage = (intrinsic = 0) => ({
  rotate: intrinsic,
  getViewport: ({ rotation = 0 }: { scale: number; rotation?: number }) =>
    rotation % 180 === 0
      ? ({ width: 300, height: 200 } as never)
      : ({ width: 200, height: 300 } as never),
})

const item = (patch: Partial<PageItem> = {}): PageItem => ({
  id: 'p',
  sourceId: 's',
  pageIndex: 0,
  rotation: 0,
  ...patch,
})

describe('describePage', () => {
  it('describes an uncropped page by its full size', () => {
    const info = describePage(fakePage(), item())
    expect(info).toMatchObject({ width: 300, height: 200, cropWidth: 300, cropHeight: 200 })
  })

  it('combines the PDF rotation with ours', () => {
    expect(describePage(fakePage(90), item({ rotation: 90 })).rotation).toBe(180)
    expect(describePage(fakePage(270), item({ rotation: 180 })).rotation).toBe(90)
  })

  it('measures the kept part of a cropped page', () => {
    const crop = { left: 0.1, top: 0.25, right: 0.2, bottom: 0.25 }
    const info = describePage(fakePage(), item({ crop }))
    expect(info.cropWidth).toBeCloseTo(210)
    expect(info.cropHeight).toBeCloseTo(100)
  })

  it('moves the crop with the page when it is turned', () => {
    // Cut 50% off the left. After a quarter turn that edge is the top of a
    // page that is now 200 wide and 300 tall, so half the height goes.
    const info = describePage(fakePage(), item({ rotation: 90, crop: { left: 0.5, top: 0, right: 0, bottom: 0 } }))
    expect(info.inset.top).toBe(0.5)
    expect(info.cropWidth).toBeCloseTo(200)
    expect(info.cropHeight).toBeCloseTo(150)
  })

  it('can ignore the crop to show the whole page', () => {
    const crop = { left: 0.5, top: 0, right: 0, bottom: 0 }
    expect(describePage(fakePage(), item({ crop }), false).cropWidth).toBe(300)
  })
})
