import { CodeIcon } from './icons'
import './Logo.css'

// The mark of the author's own site: an amber </> and the name, ending in the
// amber full stop.
export function Logo({ label }: { label: string }) {
  return (
    <a
      className="logo"
      href="https://octavianmironescu.com"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
    >
      <CodeIcon />
      <span className="logo-name">
        Mironescu Octavian<span className="logo-dot">.</span>
      </span>
    </a>
  )
}
