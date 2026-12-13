import { useState } from 'react'
import { download } from '../lib/download'
import { exportPdf } from '../lib/exportPdf'
import { suggestedName } from '../lib/naming'
import { usePages } from '../store/pagesStore'
import { SplitDialog } from './SplitDialog'
import './Toolbar.css'

export function Toolbar() {
  const pageCount = usePages((s) => s.pages.length)
  const selected = usePages((s) => s.selected)
  const canUndo = usePages((s) => s.past.length > 0)
  const canRedo = usePages((s) => s.future.length > 0)
  const { selectAll, clearSelection, rotate, remove, undo, redo } = usePages.getState()

  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [splitting, setSplitting] = useState(false)

  const hasSelection = selected.length > 0

  async function save() {
    const { pages, sources } = usePages.getState()
    setExporting(true)
    setExportError(null)
    try {
      const bytes = await exportPdf(pages, sources)
      download(bytes as Uint8Array<ArrayBuffer>, suggestedName(pages, sources))
    } catch (err) {
      console.error(err)
      setExportError('Could not build the PDF. One of the files may be damaged.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Page actions">
      <p className="toolbar-count mono" aria-live="polite">
        {pageCount} {pageCount === 1 ? 'page' : 'pages'}
        {hasSelection && <span className="toolbar-selected"> · {selected.length} selected</span>}
      </p>

      <div className="toolbar-group">
        <button type="button" className="btn" onClick={hasSelection ? clearSelection : selectAll}>
          {hasSelection ? 'Clear selection' : 'Select all'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!hasSelection}
          onClick={() => rotate(selected, -90)}
        >
          Rotate left
        </button>
        <button
          type="button"
          className="btn"
          disabled={!hasSelection}
          onClick={() => rotate(selected, 90)}
        >
          Rotate right
        </button>
        <button
          type="button"
          className="btn"
          disabled={!hasSelection}
          onClick={() => remove(selected)}
        >
          Delete
        </button>
      </div>

      <div className="toolbar-group">
        <button type="button" className="btn" disabled={!canUndo} onClick={undo} title="Ctrl+Z">
          Undo
        </button>
        <button type="button" className="btn" disabled={!canRedo} onClick={redo} title="Ctrl+Y">
          Redo
        </button>
      </div>

      <div className="toolbar-group">
        <button
          type="button"
          className="btn"
          disabled={pageCount < 2}
          onClick={() => setSplitting(true)}
        >
          Split…
        </button>
        <button
          type="button"
          className="btn btn--primary"
          disabled={pageCount === 0 || exporting}
          onClick={save}
        >
          {exporting ? 'Building…' : 'Download PDF'}
        </button>
      </div>

      <SplitDialog open={splitting} onClose={() => setSplitting(false)} />

      {exportError && (
        <p className="toolbar-error" role="alert">
          {exportError}
        </p>
      )}
    </div>
  )
}
