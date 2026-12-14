import { useTranslation } from 'react-i18next'
import { LanguageMenu } from './LanguageMenu'
import { LockIcon } from './icons'
import { ThemeToggle } from './ThemeToggle'
import './Header.css'

function Mark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 3h13l6 6v20H7z" fill="var(--accent)" />
      <path d="M20 3v6h6z" fill="var(--accent-deep)" />
      <path d="M11 15h11M11 19h11M11 23h7" stroke="#000" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function Header() {
  const { t } = useTranslation()

  return (
    <header className="header">
      <div className="header-inner">
        <a className="brand" href="/" aria-label={t('header.home')}>
          <Mark />
          <span className="brand-name">
            Riffle<span className="brand-dot">.</span>
          </span>
        </a>

        <div className="header-actions">
          <span className="privacy">
            <LockIcon />
            <span className="privacy-text">{t('header.private')}</span>
          </span>
          <LanguageMenu />
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
