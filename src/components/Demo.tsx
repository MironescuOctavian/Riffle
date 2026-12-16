import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { LockIcon, RedactIcon, SaveIcon, SearchIcon, SignIcon } from './icons'
import './Demo.css'

// The made-up company the demo searches for. Its length is what the typing
// animation counts in Demo.css.
const QUERY = 'Rimelight'

const ROWS = [
  { key: 'design', amount: '1,200.00' },
  { key: 'hosting', amount: '96.00' },
  { key: 'photos', amount: '340.00' },
]

/**
 * A small picture of the app at work, played in a loop: a word is searched
 * for, an account number is redacted, the page is signed and the file is
 * downloaded. Purely decorative, so it is hidden from screen readers, and it
 * holds still when motion is reduced.
 */
export function Demo() {
  const { t } = useTranslation()
  const steps = [
    { label: t('toolbar.find'), Icon: SearchIcon },
    { label: t('viewer.modes.redact'), Icon: RedactIcon },
    { label: t('viewer.modes.sign'), Icon: SignIcon },
    { label: 'PDF', Icon: SaveIcon },
  ]

  return (
    <div className="demo" aria-hidden="true">
      <ul className="demo-steps">
        {steps.map(({ label, Icon }, i) => (
          <li key={i} className="demo-step mono" style={{ '--i': i } as CSSProperties}>
            <Icon />
            {label}
          </li>
        ))}
      </ul>

      <div className="demo-frame">
        {/* A picture of a page, so it keeps its layout in right-to-left languages too. */}
        <div className="demo-window" dir="ltr">
          <div className="demo-bar">
            <i />
            <i />
            <i />
            <span className="demo-name mono">invoice-2041.pdf</span>
            <span className="demo-download">
              <SaveIcon />
              PDF
            </span>
          </div>

          <div className="demo-rail">
            {[1, 2, 3].map((n) => (
              <span key={n} className="demo-thumb">
                <b className="mono">{n}</b>
              </span>
            ))}
          </div>

          <div className="demo-paper">
            <div className="demo-row demo-head">
              <span className="demo-title" dir="auto">
                {t('demo.invoice')}
              </span>
              <span className="demo-number mono">#2041</span>
            </div>

            <div className="demo-row demo-to">
              <span className="demo-label" dir="auto">
                {t('demo.billedTo')}
              </span>
              <span>
                <mark className="demo-hit demo-hit--1">{QUERY}</mark> Studio
              </span>
              <span className="demo-muted">14 Linden Street</span>
            </div>

            <div className="demo-table">
              <div className="demo-line demo-line--head">
                <span dir="auto">{t('demo.item')}</span>
                <span dir="auto">{t('demo.amount')}</span>
              </div>
              {ROWS.map(({ key, amount }) => (
                <div key={key} className="demo-line">
                  <span dir="auto">{t(`demo.${key}`)}</span>
                  <span className="mono">{amount}</span>
                </div>
              ))}
              <div className="demo-line demo-line--total">
                <span dir="auto">{t('demo.total')}</span>
                <span className="mono">1,636.00</span>
              </div>
            </div>

            <div className="demo-row demo-pay">
              <span className="demo-label" dir="auto">
                {t('demo.payTo')}
              </span>
              <span className="demo-iban mono">RO49 AAAA 1B31 0075 9384 0000</span>
            </div>

            <div className="demo-sign">
              <svg viewBox="0 0 120 40" fill="none">
                <path
                  pathLength="1"
                  d="M4 30c8-4 12-22 17-22 5 0 0 24 6 24 7 0 8-16 15-16 6 0 2 14 9 14 8 0 12-8 24-10 6-1 14 0 20 2"
                />
              </svg>
              <span className="demo-handles">
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="demo-label" dir="auto">
                {t('demo.signature')}
              </span>
            </div>

            <p className="demo-thanks">
              <span dir="auto">{t('demo.thanks')}</span> <mark className="demo-hit demo-hit--2">{QUERY}</mark>
            </p>
          </div>

          <div className="demo-search mono">
            <SearchIcon />
            <span className="demo-typed">{QUERY}</span>
            <span className="demo-count">2 / 2</span>
          </div>

          <div className="demo-file">
            <span className="demo-file-icon mono">PDF</span>
            <span className="demo-file-text">
              <b className="mono">invoice-2041.pdf</b>
              <span className="mono">
                <s>2.4 MB</s> 310 KB
                <LockIcon />
              </span>
              <span className="demo-progress" />
            </span>
            <span className="demo-done">✓</span>
          </div>

          <svg className="demo-cursor" viewBox="0 0 16 20">
            <path d="M1 1v15l4-3.6 2.8 6.4 3-1.3-2.8-6.2H14z" />
          </svg>
        </div>
      </div>
    </div>
  )
}
