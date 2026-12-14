import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()

  return (
    <section className="restore" aria-label={t('restore.label')}>
      <p>
        <strong>{t('restore.question')}</strong>{' '}
        {t('restore.detail', { pages: saved.pages, files: saved.files, when: ago(saved.savedAt) })}
      </p>
      <div className="restore-actions">
        <button type="button" className="btn btn--primary" disabled={busy} onClick={onRestore}>
          {busy ? t('common.opening') : hasPages ? t('restore.addHere') : t('restore.restore')}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={onDiscard}>
          {t('restore.discard')}
        </button>
      </div>
    </section>
  )
}
