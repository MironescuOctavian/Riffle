import { useSession } from '../store/sessionStore'
import './Footer.css'

export function Footer() {
  const enabled = useSession((s) => s.enabled)
  const failed = useSession((s) => s.failed)

  return (
    <footer className="footer">
      <div className="footer-inner">
        <p className="footer-credit">
          Made by{' '}
          <a href="https://octavianmironescu.com" target="_blank" rel="noopener noreferrer">
            Octavian Mironescu
          </a>
        </p>

        <nav className="footer-links" aria-label="Links">
          <a href="https://octavianmironescu.com" target="_blank" rel="noopener noreferrer">
            Portfolio
          </a>
          <a href="https://github.com/MironescuOctavian" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
        </nav>

        <p className="footer-autosave">
          <button
            type="button"
            className="footer-toggle"
            aria-pressed={enabled}
            title={
              enabled
                ? 'Your pages are kept in this browser, on this device only, so a refresh does not lose them. Click to turn it off and delete what was kept.'
                : 'Click to keep your pages in this browser, on this device only, so a refresh does not lose them.'
            }
            onClick={() => {
              const next = !enabled
              useSession.getState().setEnabled(next)
              // Turning it off also removes what was kept, including an old session.
              if (!next) useSession.getState().settle()
            }}
          >
            Autosave: {enabled ? (failed ? 'could not save' : 'on') : 'off'}
          </button>
        </p>

        <p className="footer-note">
          <span>
            Pages are drawn with{' '}
            <a href="https://mozilla.github.io/pdf.js/" target="_blank" rel="noopener noreferrer">
              pdf.js
            </a>{' '}
            and saved with{' '}
            <a href="https://pdf-lib.js.org/" target="_blank" rel="noopener noreferrer">
              pdf-lib
            </a>
            .
          </span>
        </p>
      </div>
    </footer>
  )
}
