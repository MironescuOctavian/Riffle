import { describe, expect, it } from 'vitest'
import type { PageItem } from '../store/types'
import { describePage, paintMarks } from './pageView'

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

describe('paintMarks', () => {
  // A context that only records what it is asked to do.
  function recorder() {
    const calls: [string, ...unknown[]][] = []
    const ctx = new Proxy(
      {},
      {
        get: (_, name: string) => (...args: unknown[]) => {
          calls.push([name, ...args])
        },
        set: (_, name: string, value) => {
          calls.push([`set ${name}`, value])
          return true
        },
      },
    )
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
  }

  const place = { rotation: 0, width: 200, height: 400, originX: 0, originY: 0, scale: 2 }
  const line = { id: 'l', kind: 'draw' as const, points: [[0.25, 0.25], [0.5, 0.5]] as [number, number][], width: 3, color: '#ff0000' }
  const note = { id: 'n', kind: 'text' as const, x: 0.5, y: 0.25, text: 'a\nb', size: 10, color: '#00ff00' }

  it('scales a stroke from fractions of the page to canvas pixels', () => {
    const { ctx, calls } = recorder()
    paintMarks(ctx, [line], place)
    expect(calls).toContainEqual(['moveTo', 100, 200])
    expect(calls).toContainEqual(['lineTo', 200, 400])
    expect(calls).toContainEqual(['set lineWidth', 6])
  })

  it('draws a one-point stroke as a dot', () => {
    const { ctx, calls } = recorder()
    paintMarks(ctx, [{ ...line, points: [[0.5, 0.5]] }], place)
    expect(calls.some(([name]) => name === 'arc')).toBe(true)
    expect(calls.some(([name]) => name === 'lineTo')).toBe(false)
  })

  it('draws each line of text below the last, at the baseline', () => {
    const { ctx, calls } = recorder()
    paintMarks(ctx, [note], place)
    expect(calls).toContainEqual(['translate', 200, 200])
    expect(calls).toContainEqual(['set font', expect.stringContaining('20px')])
    // First baseline 0.95 * 10 * 2 = 19, the second 1.2 * 10 * 2 = 24 lower.
    expect(calls).toContainEqual(['fillText', 'a', 0, 19])
    expect(calls).toContainEqual(['fillText', 'b', 0, 43])
  })

  it('moves marks with the page when it is turned, and offsets by the crop', () => {
    const { ctx, calls } = recorder()
    // A quarter turn: a point at (0.25, 0.25) of the stored page is at
    // (0.75, 0.25) of the displayed one, which is 100 wide and 200 tall.
    paintMarks(ctx, [line], { rotation: 90, width: 100, height: 200, originX: 10, originY: 20, scale: 1 })
    expect(calls).toContainEqual(['moveTo', 65, 30])
  })

  it('turns text about its own corner', () => {
    const { ctx, calls } = recorder()
    paintMarks(ctx, [note], { ...place, rotation: 90 })
    expect(calls).toContainEqual(['rotate', Math.PI / 2])
  })

  it('paints a signature as its strokes, sized from the page as stored', () => {
    const { ctx, calls } = recorder()
    const sign = {
      id: 's',
      kind: 'sign' as const,
      x: 0.5,
      y: 0.25,
      width: 0.5,
      ratio: 0.5,
      strokes: [[[0, 0], [1, 1]]] as [number, number][][],
      ink: 0.02,
      color: '#111111',
    }
    // Page 200 wide: the box is 100 wide, so the line is 2 thick, drawn at
    // twice the size on the canvas.
    paintMarks(ctx, [sign], place)
    expect(calls).toContainEqual(['set lineWidth', 4])
    expect(calls).toContainEqual(['moveTo', 200, 200])
    expect(calls).toContainEqual(['lineTo', 400, 300])
  })

  it('fills a highlight see-through', () => {
    const { ctx, calls } = recorder()
    const hl = { id: 'h', kind: 'shape' as const, shape: 'highlight' as const, x1: 0.5, y1: 0.25, x2: 0.25, y2: 0.5, width: 2, color: '#ffeb3b' }
    paintMarks(ctx, [hl], place)
    expect(calls).toContainEqual(['set globalAlpha', 0.35])
    // Dragged backwards, still drawn from its top left corner.
    expect(calls).toContainEqual(['fillRect', 100, 200, 100, 200])
  })

  it('outlines a box and strokes an arrow with a head', () => {
    const box = { id: 'b', kind: 'shape' as const, shape: 'box' as const, x1: 0.25, y1: 0.25, x2: 0.5, y2: 0.5, width: 3, color: '#ff0000' }
    const first = recorder()
    paintMarks(first.ctx, [box], place)
    expect(first.calls).toContainEqual(['strokeRect', 100, 200, 100, 200])
    expect(first.calls).toContainEqual(['set lineWidth', 6])

    const second = recorder()
    paintMarks(second.ctx, [{ ...box, shape: 'arrow' }], place)
    // The shaft, then both barbs of the head meet at the tip.
    expect(second.calls.filter(([name]) => name === 'lineTo')).toHaveLength(3)
    expect(second.calls.filter(([name]) => name === 'moveTo')).toHaveLength(2)
  })
})
