import { useRef, useState } from 'react'
import './DropZone.css'

type Props = {
  onFiles: (files: File[]) => void
  compact?: boolean
}

function onlyPdfs(list: FileList | null): File[] {
  return Array.from(list ?? []).filter(
    (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
  )
}

export function DropZone({ onFiles, compact = false }: Props) {
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  function take(list: FileList | null) {
    const pdfs = onlyPdfs(list)
    if (pdfs.length > 0) onFiles(pdfs)
  }

  return (
    <div
      className={`dropzone${over ? ' is-over' : ''}${compact ? ' is-compact' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        take(e.dataTransfer.files)
      }}
    >
      <p className="dropzone-title">
        {compact ? 'Add more PDFs' : 'Drop PDFs here'}
      </p>
      {!compact && (
        <p className="dropzone-hint">
          Drop one file to rearrange its pages, or several to merge them.
        </p>
      )}
      <button type="button" onClick={() => input.current?.click()}>
        Choose files
      </button>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          take(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}
