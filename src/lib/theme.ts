export type ThemePref = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

export const THEME_KEY = 'riffle-theme'

export const isThemePref = (value: unknown): value is ThemePref =>
  value === 'system' || value === 'light' || value === 'dark'

export const resolveTheme = (pref: ThemePref, systemIsDark: boolean): Theme =>
  pref === 'system' ? (systemIsDark ? 'dark' : 'light') : pref

// The toggle walks through the three choices in a fixed loop.
export const nextPref = (pref: ThemePref): ThemePref =>
  pref === 'system' ? 'light' : pref === 'light' ? 'dark' : 'system'
