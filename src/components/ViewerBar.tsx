import type { ReactNode } from 'react'
import { CloseIcon, RotateLeftIcon, RotateRightIcon } from './icons'
import { HINTS, MODES, type Mode } from './viewerModes'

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
  return (
    <header className="viewer-bar">
      <div className="viewer-nav">
        <button type="button" className="btn" disabled={index === 0} onClick={() => onGo(index - 1)}>
          Previous
        </button>
        <button
          type="button"
          className="btn"
          disabled={index === total - 1}
          onClick={() => onGo(index + 1)}
        >
          Next
        </button>
      </div>

      <p className="viewer-title" aria-live="polite">
        <strong>
          Page {index + 1} of {total}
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
              title="The previous page that matches the search"
            >
              Previous match
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onMatch(1)}
              title="The next page that matches the search"
            >
              Next match
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => onRotate(-90)}
          aria-label="Rotate left"
          title="Rotate left"
        >
          <RotateLeftIcon />
        </button>
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => onRotate(90)}
          aria-label="Rotate right"
          title="Rotate right"
        >
          <RotateRightIcon />
        </button>
        <button
          type="button"
          className="btn btn--icon"
          onClick={onClose}
          aria-label="Close"
          title="Close"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="viewer-toolrow">
        <div className="viewer-modes" role="group" aria-label="Tool">
          {MODES.map((m) => (
            <button
              key={m.mode}
              type="button"
              className={mode === m.mode ? 'btn btn--primary' : 'btn'}
              aria-pressed={mode === m.mode}
              onClick={() => onMode(m.mode)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <p className="viewer-hint">{HINTS[mode]}</p>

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
