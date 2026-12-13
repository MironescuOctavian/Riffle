import { usePages } from '../store/pagesStore'
import './Toolbar.css'

export function Toolbar() {
  const pageCount = usePages((s) => s.pages.length)
  const selected = usePages((s) => s.selected)
  const canUndo = usePages((s) => s.past.length > 0)
  const canRedo = usePages((s) => s.future.length > 0)
  const { selectAll, clearSelection, rotate, remove, undo, redo } = usePages.getState()

  const hasSelection = selected.length > 0

  return (
    <div className="toolbar" role="toolbar" aria-label="Page actions">
      <p className="toolbar-count" aria-live="polite">
        {pageCount} {pageCount === 1 ? 'page' : 'pages'}
        {hasSelection && <span> · {selected.length} selected</span>}
      </p>

      <div className="toolbar-group">
        <button type="button" onClick={hasSelection ? clearSelection : selectAll}>
          {hasSelection ? 'Clear selection' : 'Select all'}
        </button>
        <button type="button" disabled={!hasSelection} onClick={() => rotate(selected, -90)}>
          Rotate left
        </button>
        <button type="button" disabled={!hasSelection} onClick={() => rotate(selected, 90)}>
          Rotate right
        </button>
        <button type="button" disabled={!hasSelection} onClick={() => remove(selected)}>
          Delete
        </button>
      </div>

      <div className="toolbar-group">
        <button type="button" disabled={!canUndo} onClick={undo} title="Ctrl+Z">
          Undo
        </button>
        <button type="button" disabled={!canRedo} onClick={redo} title="Ctrl+Y">
          Redo
        </button>
      </div>
    </div>
  )
}
