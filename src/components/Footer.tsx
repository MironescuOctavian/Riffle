import { Trans, useTranslation } from 'react-i18next'
import { useSession } from '../store/sessionStore'
import { GitHubIcon } from './icons'
import { Logo } from './Logo'
import './Footer.css'

const REPO = 'https://github.com/MironescuOctavian/riffle'
const YEAR = new Date().getFullYear()

export function Footer() {
  const { t } = useTranslation()
  const enabled = useSession((s) => s.enabled)
  const failed = useSession((s) => s.failed)
  const state = enabled ? (failed ? t('footer.autosaveFailed') : t('footer.autosaveOn')) : t('footer.autosaveOff')

  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-col">
          <Logo label={t('footer.portfolioLabel')} />
          <p className="footer-note">© {YEAR} octavianmironescu.com</p>
        </div>

        <div className="footer-col footer-col--mid">
          <button
            type="button"
            className="footer-toggle"
            aria-pressed={enabled}
            title={enabled ? t('footer.autosaveTitleOn') : t('footer.autosaveTitleOff')}
            onClick={() => {
              const next = !enabled
              useSession.getState().setEnabled(next)
              // Turning it off also removes what was kept, including an old session.
              if (!next) useSession.getState().settle()
            }}
          >
            {t('footer.autosave', { state })}
          </button>
          <p className="footer-note">
            <Trans
              i18nKey="footer.built"
              components={{
                pdfjs: <a href="https://mozilla.github.io/pdf.js/" target="_blank" rel="noopener noreferrer" />,
                pdflib: <a href="https://pdf-lib.js.org/" target="_blank" rel="noopener noreferrer" />,
              }}
            />
          </p>
        </div>

        <a
          className="footer-github"
          href={REPO}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('footer.githubLabel')}
        >
          <GitHubIcon />
          {t('footer.github')}
        </a>
      </div>
    </footer>
  )
}
