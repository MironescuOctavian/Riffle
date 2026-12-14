import { Trans, useTranslation } from 'react-i18next'
import { DropZone } from './DropZone'
import { ScanIcon, ShieldIcon, UserIcon } from './icons'
import './Hero.css'

type Props = {
  onFiles: (files: File[]) => void
  busy: boolean
  dragging: boolean
}

export function Hero({ onFiles, busy, dragging }: Props) {
  const { t } = useTranslation()

  return (
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow">{t('hero.eyebrow')}</p>
        <h1>
          <Trans i18nKey="hero.title" components={{ accent: <span className="hero-accent" /> }} />
        </h1>
        <p className="hero-lede">{t('hero.lede')}</p>

        <DropZone onFiles={onFiles} busy={busy} dragging={dragging} />
        <p className="hero-formats mono">{t('hero.formats')}</p>

        <ul className="hero-points">
          <li>
            <ShieldIcon />
            {t('hero.points.private')}
          </li>
          <li>
            <UserIcon />
            {t('hero.points.account')}
          </li>
          <li>
            <ScanIcon />
            {t('hero.points.scans')}
          </li>
        </ul>
      </div>

      <Deck stamp={t('hero.sheetStamp')} />
    </section>
  )
}

// A few sheets that fan out once when the page loads and spread a little on
// hover. Each one shows something the app does. Purely decorative.
function Deck({ stamp }: { stamp: string }) {
  return (
    <div className="deck" aria-hidden="true">
      <div className="sheet sheet-1">
        <span className="sheet-number mono">01</span>
        <span className="sheet-title" />
        <span className="sheet-body" />
        <span className="sheet-redact" />
      </div>

      <div className="sheet sheet-2">
        <span className="sheet-number mono">02</span>
        <span className="sheet-title" />
        <span className="sheet-body" />
        <span className="sheet-found" />
      </div>

      <div className="sheet sheet-3">
        <span className="sheet-number mono">03</span>
        <span className="sheet-title" />
        <span className="sheet-body" />
        <span className="sheet-stamp mono">{stamp}</span>
      </div>

      <div className="sheet sheet-4">
        <span className="sheet-number mono">04</span>
        <span className="sheet-title" />
        <span className="sheet-body" />
        <svg className="sheet-signature" viewBox="0 0 120 40" fill="none">
          <path
            d="M4 30c8-4 12-22 17-22 5 0 0 24 6 24 7 0 8-16 15-16 6 0 2 14 9 14 8 0 12-8 24-10 6-1 14 0 20 2"
            stroke="#1a73e8"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="sheet-fold" />
      </div>
    </div>
  )
}
