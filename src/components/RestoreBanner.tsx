import { ago } from '../lib/ago'
import type { Summary } from '../lib/sessionDb'
import './RestoreBanner.css'

type Props = {
  saved: Summary
  // With pages already open, the old ones are added after them.
  hasPages: boolean
  busy: boolean
  onRestore: () => void
  onDiscard: () => void
}

// Offered when an earlier visit left work behind in this browser.
export function RestoreBanner({ saved, hasPages, busy, onRestore, onDiscard }: Props) {
  const pages = `${saved.pages} ${saved.pages === 1 ? 'page' : 'pages'}`
  const files = `${saved.files} ${saved.files === 1 ? 'file' : 'files'}`

  return (
    <section className="restore" aria-label="Earlier session">
      <p>
        <strong>Pick up where you left off?</strong> {pages} from {files}, saved {ago(saved.savedAt)}. It
        is kept in this browser only.
      </p>
      <div className="restore-actions">
        <button type="button" className="btn btn--primary" disabled={busy} onClick={onRestore}>
          {busy ? 'Opening…' : hasPages ? 'Add them here' : 'Restore'}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={onDiscard}>
          Discard
        </button>
      </div>
    </section>
  )
}
