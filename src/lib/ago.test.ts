import { describe, expect, it } from 'vitest'
import { ago } from './ago'

const now = Date.parse('2026-06-10T12:00:00Z')

describe('ago', () => {
  it('says a moment ago for anything under a minute', () => {
    expect(ago(now - 20_000, now)).toBe('a moment ago')
  })

  it('counts minutes, hours and days back', () => {
    expect(ago(now - 5 * 60_000, now)).toBe('5 minutes ago')
    expect(ago(now - 3 * 3_600_000, now)).toBe('3 hours ago')
    expect(ago(now - 2 * 86_400_000, now)).toBe('2 days ago')
  })

  it('uses plain words for one day', () => {
    expect(ago(now - 86_400_000, now)).toBe('yesterday')
  })
})
