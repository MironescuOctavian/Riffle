import './Footer.css'

export function Footer() {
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
