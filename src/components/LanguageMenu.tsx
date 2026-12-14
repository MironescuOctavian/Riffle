import { useTranslation } from 'react-i18next'
import { LANGUAGES, setLanguage, type LanguageCode } from '../i18n'
import { GlobeIcon } from './icons'
import { Menu, MenuItem } from './Menu'
import './LanguageMenu.css'

// Picks the language of the page. Each language is named in itself.
export function LanguageMenu() {
  const { t, i18n } = useTranslation()
  const current = i18n.language.split('-')[0]

  return (
    <div className="language" aria-label={t('header.language')} role="group">
      <Menu
        label={
          <>
            <GlobeIcon />
            <span className="language-code mono">{current.toUpperCase()}</span>
          </>
        }
        title={t('header.language')}
        align="end"
      >
        {LANGUAGES.map((l) => (
          <MenuItem
            key={l.code}
            lang={l.code}
            aria-current={current === l.code}
            className={`menu-item${current === l.code ? ' is-current' : ''}`}
            onClick={() => void setLanguage(l.code as LanguageCode)}
          >
            {l.name}
          </MenuItem>
        ))}
      </Menu>
    </div>
  )
}
