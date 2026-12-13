import { describe, expect, it } from 'vitest'
import { isThemePref, nextPref, resolveTheme } from './theme'

describe('resolveTheme', () => {
  it('follows the system only when asked to', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('lets an explicit choice win over the system', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})

describe('nextPref', () => {
  it('cycles system, light, dark and back', () => {
    expect(nextPref('system')).toBe('light')
    expect(nextPref('light')).toBe('dark')
    expect(nextPref('dark')).toBe('system')
  })
})

describe('isThemePref', () => {
  it('rejects values that were not saved by us', () => {
    expect(isThemePref('dark')).toBe(true)
    expect(isThemePref('sepia')).toBe(false)
    expect(isThemePref(null)).toBe(false)
  })
})
