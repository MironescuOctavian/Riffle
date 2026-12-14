import { useTranslation } from 'react-i18next'
import { useTheme } from '../hooks/useTheme'
import { nextPref } from '../lib/theme'
import { MoonIcon, MonitorIcon, SunIcon } from './icons'

const ICONS = { system: MonitorIcon, light: SunIcon, dark: MoonIcon }

export function ThemeToggle() {
  const { t } = useTranslation()
  const { pref, cycle } = useTheme()
  const Current = ICONS[pref]
  const name = (p: typeof pref) => t(`header.theme.${p}`)

  return (
    <button
      type="button"
      className="btn btn--icon"
      onClick={cycle}
      aria-label={t('header.themeLabel', { pref: name(pref), next: name(nextPref(pref)) })}
      title={t('header.themeTitle', { pref: name(pref) })}
    >
      <Current />
    </button>
  )
}
