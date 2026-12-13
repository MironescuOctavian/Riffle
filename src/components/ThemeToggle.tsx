import { useTheme } from '../hooks/useTheme'
import { nextPref } from '../lib/theme'
import { MoonIcon, MonitorIcon, SunIcon } from './icons'

const ICONS = { system: MonitorIcon, light: SunIcon, dark: MoonIcon }

export function ThemeToggle() {
  const { pref, cycle } = useTheme()
  const Current = ICONS[pref]

  return (
    <button
      type="button"
      className="btn btn--icon"
      onClick={cycle}
      aria-label={`Theme: ${pref}. Switch to ${nextPref(pref)}.`}
      title={`Theme: ${pref}`}
    >
      <Current />
    </button>
  )
}
