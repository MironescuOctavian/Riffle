import type { CSSProperties } from 'react'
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

      <Demo />
    </section>
  )
}

// A page that is worked on in a loop: a search match is highlighted, a line is
// redacted, a signature is drawn and the file is saved. Purely decorative, so
// it is hidden from screen readers, and still when motion is reduced.
function Demo() {
  const { t } = useTranslation()
  const steps = [t('toolbar.find'), t('viewer.modes.redact'), t('viewer.modes.sign'), 'PDF']

  return (
    <div className="demo" aria-hidden="true">
      <ul className="demo-steps">
        {steps.map((label, i) => (
          <li key={i} className="demo-step mono" style={{ '--i': i } as CSSProperties}>
            {label}
          </li>
        ))}
      </ul>

      <div className="demo-page">
        <span className="demo-title" />
        <span className="demo-lines" />
        <span className="demo-found" />
        <span className="demo-redact" />
        <svg className="demo-signature" viewBox="0 0 120 40" fill="none">
          <path
            pathLength="1"
            d="M4 30c8-4 12-22 17-22 5 0 0 24 6 24 7 0 8-16 15-16 6 0 2 14 9 14 8 0 12-8 24-10 6-1 14 0 20 2"
            stroke="#1a73e8"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="demo-badge mono">PDF</span>
      </div>
    </div>
  )
}
