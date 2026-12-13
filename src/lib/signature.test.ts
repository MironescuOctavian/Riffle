import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  loadSignature,
  makeSignature,
  parseSignature,
  placeSignature,
  saveSignature,
} from './signature'

describe('makeSignature', () => {
  it('cuts the pad down to the ink and scales it to a box', () => {
    const sig = makeSignature([[[100, 50], [300, 50], [300, 100]]], 4)!
    expect(sig.strokes).toEqual([[[0, 0], [1, 0], [1, 1]]])
    expect(sig.ratio).toBeCloseTo(0.25)
    expect(sig.ink).toBeCloseTo(4 / 200)
  })

  it('gives a dot a box as wide as its pen', () => {
    const sig = makeSignature([[[10, 10]]], 4)!
    expect(sig.ratio).toBe(1)
    expect(sig.strokes).toEqual([[[0, 0]]])
  })

  it('keeps every stroke', () => {
    const sig = makeSignature([[[0, 0], [10, 10]], [[10, 0], [0, 10]]], 2)!
    expect(sig.strokes).toHaveLength(2)
  })

  it('is nothing for an empty pad', () => {
    expect(makeSignature([], 4)).toBeNull()
    expect(makeSignature([[]], 4)).toBeNull()
  })
})

describe('parseSignature', () => {
  const good = { strokes: [[[0, 0], [1, 1]]], ratio: 0.3, ink: 0.01 }

  it('accepts what makeSignature produces', () => {
    expect(parseSignature(good)).toEqual(good)
  })

  it('rejects anything that is not a signature', () => {
    expect(parseSignature(null)).toBeNull()
    expect(parseSignature('x')).toBeNull()
    expect(parseSignature({ ...good, strokes: [] })).toBeNull()
    expect(parseSignature({ ...good, strokes: [[[0, 'a']]] })).toBeNull()
    expect(parseSignature({ ...good, strokes: [[[0, Infinity]]] })).toBeNull()
    expect(parseSignature({ ...good, ratio: 0 })).toBeNull()
    expect(parseSignature({ ...good, ink: 5 })).toBeNull()
    expect(parseSignature({ ratio: 1 })).toBeNull()
  })
})

describe('saving', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })
  })

  const sig = { strokes: [[[0, 0], [1, 1]] as [number, number][]], ratio: 0.3, ink: 0.01 }

  it('keeps a signature and gives it back', () => {
    saveSignature(sig)
    expect(loadSignature()).toEqual(sig)
  })

  it('forgets it when asked', () => {
    saveSignature(sig)
    saveSignature(null)
    expect(loadSignature()).toBeNull()
  })

  it('ignores damaged data', () => {
    store.set('riffle:signature', '{oops')
    expect(loadSignature()).toBeNull()
    store.set('riffle:signature', '{"ratio":1}')
    expect(loadSignature()).toBeNull()
  })

  it('copes with storage that throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {},
    })
    expect(loadSignature()).toBeNull()
    expect(() => saveSignature(sig)).not.toThrow()
  })
})

describe('placeSignature', () => {
  const sig = { strokes: [[[0, 0], [1, 1]] as [number, number][]], ratio: 0.5, ink: 0.01 }
  const page = { width: 400, height: 800 }

  it('centres the signature on the point', () => {
    const m = placeSignature(sig, [0.5, 0.5], 0.4, '#111111', page, 's')
    // 0.4 * 400 = 160 wide and 80 tall, which is 0.1 of the page's height.
    expect(m.x).toBeCloseTo(0.3)
    expect(m.y).toBeCloseTo(0.45)
    expect(m).toMatchObject({ kind: 'sign', width: 0.4, ratio: 0.5, color: '#111111' })
  })

  it('keeps it on the page near the edges', () => {
    const m = placeSignature(sig, [0.98, 0.99], 0.4, '#111111', page, 's')
    expect(m.x).toBeCloseTo(0.6)
    expect(m.y).toBeCloseTo(0.9)
    expect(placeSignature(sig, [0, 0], 0.4, '#111', page, 's')).toMatchObject({ x: 0, y: 0 })
  })
})
