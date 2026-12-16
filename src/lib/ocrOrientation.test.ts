import { describe, expect, it, vi } from 'vitest'
import { bestReading, type Turn } from './ocrOrientation'

const reading = (confidence: number, ...texts: string[]) => ({
  confidence,
  words: texts.map((text) => ({ text })),
})

describe('bestReading', () => {
  it('does not turn a page that reads well', async () => {
    const read = vi.fn(async () => reading(91, 'Invoice'))
    expect((await bestReading(read)).turn).toBe(0)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('turns a sideways page until it reads', async () => {
    const read = vi.fn(async (turn: Turn) =>
      turn === 270 ? reading(88, 'Total', 'due') : reading(41, '|||', 'ii'),
    )
    const best = await bestReading(read)
    expect(best.turn).toBe(270)
    expect(best.words.map((w) => w.text)).toEqual(['Total', 'due'])
    expect(read).not.toHaveBeenCalledWith(180)
  })

  it('stays upright when no way is better', async () => {
    expect((await bestReading(async () => reading(0))).turn).toBe(0)
  })
})
