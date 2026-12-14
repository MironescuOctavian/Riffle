import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseIcon, RotateLeftIcon, RotateRightIcon } from './icons'
import { MODES, type Mode } from './viewerModes'

type Props = {
  index: number
  total: number
  // The size, match count and file name shown after the page number.
  details: string
  // How many pages match the search, which decides whether to offer jumps.
  matchingPages: number
  mode: Mode
  onMode: (mode: Mode) => void
  onGo: (index: number) => void
  onMatch: (by: 1 | -1) => void
  onRotate: (by: 90 | -90) => void
  onClose: () => void
  // The options of the tool in use, and a warning about the text typed.
  children?: ReactNode
  warning?: string
}

// The top of the full size view: where you are, how to move, which tool is in
// use and its options.
export function ViewerBar({
  index,
  total,
  details,
  matchingPages,
  mode,
  onMode,
  onGo,
  onMatch,
  onRotate,
  onClose,
  children,
  warning,
}: Props) {
  const { t } = useTranslation()

  return (
    <header className="viewer-bar">
      <div className="viewer-nav">
        <button type="button" className="btn" disabled={index === 0} onClick={() => onGo(index - 1)}>
          {t('viewer.previous')}
        </button>
        <button
          type="button"
          className="btn"
          disabled={index === total - 1}
          onClick={() => onGo(index + 1)}
        >
          {t('viewer.next')}
        </button>
      </div>

      <p className="viewer-title" aria-live="polite">
        <strong>
          {t('viewer.pageOf', { n: index + 1, total })}
        </strong>
        <span className="mono">{details}</span>
      </p>

      <div className="viewer-tools">
        {matchingPages > 0 && (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => onMatch(-1)}
              title={t('viewer.previousMatchTitle')}
            >
              {t('viewer.previousMatch')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onMatch(1)}
              title={t('viewer.nextMatchTitle')}
            >
              {t('viewer.nextMatch')}
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => onRotate(-90)}
          aria-label={t('common.rotateLeft')}
          title={t('common.rotateLeft')}
        >
          <RotateLeftIcon />
        </button>
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => onRotate(90)}
          aria-label={t('common.rotateRight')}
          title={t('common.rotateRight')}
        >
          <RotateRightIcon />
        </button>
        <button
          type="button"
          className="btn btn--icon"
          onClick={onClose}
          aria-label={t('common.close')}
          title={t('common.close')}
        >
          <CloseIcon />
        </button>
      </div>

      <div className="viewer-toolrow">
        <div className="viewer-modes" role="group" aria-label={t('viewer.tool')}>
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              className={mode === m ? 'btn btn--primary' : 'btn'}
              aria-pressed={mode === m}
              onClick={() => onMode(m)}
            >
              {t(`viewer.modes.${m}`)}
            </button>
          ))}
        </div>

        <p className="viewer-hint">{t(`viewer.hints.${mode}`)}</p>

        {children}

        {warning && (
          <p className="viewer-warning" role="alert">
            {warning}
          </p>
        )}
      </div>
    </header>
  )
}
