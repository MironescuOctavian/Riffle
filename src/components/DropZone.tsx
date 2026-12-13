import { useRef } from 'react'
import { ACCEPT } from '../lib/fileTypes'
import { UploadIcon } from './icons'
import './DropZone.css'

type Props = {
  onFiles: (files: File[]) => void
  compact?: boolean
  busy?: boolean
  dragging?: boolean
}

// Dropping is handled for the whole window (see useFileDrag). This
// component is the visible target and the "choose files" fallback.
export function DropZone({ onFiles, compact = false, busy = false, dragging = false }: Props) {
  const input = useRef<HTMLInputElement>(null)

  const title = busy
    ? 'Reading your files…'
    : compact
      ? 'Add more PDFs or images'
      : 'Drop PDFs or images here'

  return (
    <div
      className={`dropzone${dragging ? ' is-over' : ''}${compact ? ' is-compact' : ''}`}
      aria-busy={busy}
    >
      {!compact && (
        <span className="dropzone-icon">
          <UploadIcon />
        </span>
      )}

      <div className="dropzone-text">
        <p className="dropzone-title">{title}</p>
        {!compact && (
          <p className="dropzone-hint">
            Drop them anywhere on this page, or pick them from your computer.
          </p>
        )}
      </div>

      <button
        type="button"
        className={`btn${compact ? '' : ' btn--primary btn--lg'}`}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        Choose files
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
    </div>
  )
}
