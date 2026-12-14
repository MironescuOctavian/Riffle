import { useTranslation } from 'react-i18next'
import './DropOverlay.css'

// Covers the page while a file is being dragged over it. It ignores the
// pointer so the drop itself still reaches the window.
export function DropOverlay({ show }: { show: boolean }) {
  const { t } = useTranslation()
  if (!show) return null
  return (
    <div className="drop-overlay" aria-hidden="true">
      <div className="drop-overlay-card">
        <p>{t('drop.overlay')}</p>
      </div>
    </div>
  )
}
