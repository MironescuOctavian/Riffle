import { useCallback, useEffect, useState } from 'react'
import { THEME_KEY, isThemePref, nextPref, resolveTheme, type ThemePref } from '../lib/theme'

function readPref(): ThemePref {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    return isThemePref(saved) ? saved : 'system'
  } catch {
    return 'system'
  }
}

export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(readPref)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(pref, media.matches)
    }
    apply()

    // Only a "system" choice needs to react to the OS changing theme.
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [pref])

  const cycle = useCallback(() => {
    setPref((current) => {
      const next = nextPref(current)
      try {
        localStorage.setItem(THEME_KEY, next)
      } catch {
        // Private mode can refuse storage. The choice still works for now.
      }
      return next
    })
  }, [])

  return { pref, cycle }
}
