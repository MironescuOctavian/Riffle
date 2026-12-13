import { describe, expect, it } from 'vitest'
import { planSplit, splitFileNames } from './split'

const groups = (plan: ReturnType<typeof planSplit>) => {
  if (!plan.ok) throw new Error(plan.error)
  return plan.groups
}

describe('planSplit: each', () => {
  it('makes one group per page', () => {
    expect(groups(planSplit(3, { kind: 'each' }))).toEqual([[0], [1], [2]])
  })

  it('refuses an empty document', () => {
    expect(planSplit(0, { kind: 'each' }).ok).toBe(false)
  })
})

describe('planSplit: every', () => {
  it('cuts the pages into chunks and keeps the remainder', () => {
    expect(groups(planSplit(5, { kind: 'every', size: 2 }))).toEqual([[0, 1], [2, 3], [4]])
  })

  it('gives one group when the chunk is larger than the document', () => {
    expect(groups(planSplit(3, { kind: 'every', size: 10 }))).toEqual([[0, 1, 2]])
  })

  it.each([0, -1, 1.5, NaN])('rejects a size of %s', (size) => {
    expect(planSplit(5, { kind: 'every', size }).ok).toBe(false)
  })
})

describe('planSplit: ranges', () => {
  it('reads pages and ranges, using 1-based page numbers', () => {
    expect(groups(planSplit(9, { kind: 'ranges', text: '1-3, 5, 7 - 9' }))).toEqual([
      [0, 1, 2],
      [4],
      [6, 7, 8],
    ])
  })

  it('ignores stray separators', () => {
    expect(groups(planSplit(4, { kind: 'ranges', text: ' 2 ,, 4; ' }))).toEqual([[1], [3]])
  })

  it('allows overlapping ranges', () => {
    expect(groups(planSplit(4, { kind: 'ranges', text: '1-3, 2-4' }))).toEqual([
      [0, 1, 2],
      [1, 2, 3],
    ])
  })

  it.each(['', '   ', 'abc', '1-', '-3', '1-2-3', '0', '5', '3-9', '3-2'])(
    'rejects "%s"',
    (text) => {
      expect(planSplit(4, { kind: 'ranges', text }).ok).toBe(false)
    },
  )

  it('names the part that is wrong', () => {
    const plan = planSplit(4, { kind: 'ranges', text: '1-2, 9' })
    expect(plan).toEqual({ ok: false, error: '"9" is outside pages 1 to 4.' })
  })
})

describe('splitFileNames', () => {
  it('labels single pages and ranges', () => {
    expect(splitFileNames('report', [[0], [1, 2, 3]])).toEqual([
      'report-page-1.pdf',
      'report-pages-2-4.pdf',
    ])
  })

  it('keeps names unique when a range repeats', () => {
    expect(splitFileNames('r', [[0, 1], [0, 1], [0, 1]])).toEqual([
      'r-pages-1-2.pdf',
      'r-pages-1-2-2.pdf',
      'r-pages-1-2-3.pdf',
    ])
  })
})
