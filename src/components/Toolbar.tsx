import { lazy, Suspense, useState } from 'react'
import { download } from '../lib/download'
import { loadBlank } from '../lib/loadFiles'
import { baseName, suggestedName } from '../lib/naming'
import { useOptions } from '../store/optionsStore'
import { selectedInOrder, usePages } from '../store/pagesStore'
import { useSearch } from '../store/searchStore'
import { activeCount } from '../lib/stamp'
import { Menu, MenuDivider, MenuItem } from './Menu'
import { FindBar } from './FindBar'
import './Toolbar.css'

// The dialogs and pdf-lib are only fetched when someone opens them.
const DocumentDialog = lazy(() => import('./DocumentDialog').then((m) => ({ default: m.DocumentDialog })))
const ImagesDialog = lazy(() => import('./ImagesDialog').then((m) => ({ default: m.ImagesDialog })))
const OcrDialog = lazy(() => import('./OcrDialog').then((m) => ({ default: m.OcrDialog })))
const SplitDialog = lazy(() => import('./SplitDialog').then((m) => ({ default: m.SplitDialog })))

export function Toolbar() {
  const pageCount = usePages((s) => s.pages.length)
  const selected = usePages((s) => s.selected)
  const canUndo = usePages((s) => s.past.length > 0)
  const canRedo = usePages((s) => s.future.length > 0)
  const store = usePages.getState()

  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [splitting, setSplitting] = useState(false)
  const [imaging, setImaging] = useState(false)
  const [reading, setReading] = useState(false)
  const [documenting, setDocumenting] = useState(false)
  const active = useOptions((s) => activeCount(s.options))
  const finding = useSearch((s) => s.open)

  const hasSelection = selected.length > 0

  // Anything that builds a file shares the same busy and error handling.
  async function build(task: () => Promise<void>, failure: string) {
    setExporting(true)
    setError(null)
    try {
      await task()
    } catch (err) {
      console.error(err)
      setError(failure)
    } finally {
      setExporting(false)
    }
  }

  const saveAll = () =>
    build(async () => {
      const { exportPdf } = await import('../lib/exportClient')
      const { pages, sources } = usePages.getState()
      const bytes = await exportPdf(pages, sources, useOptions.getState().options)
      download(bytes as Uint8Array<ArrayBuffer>, suggestedName(pages, sources))
    }, 'Could not build the PDF. One of the files may be damaged.')

  const extractSelected = () =>
    build(async () => {
      const { exportPdf } = await import('../lib/exportClient')
      const { pages, sources, selected } = usePages.getState()
      const chosen = selectedInOrder(pages, selected)
      const bytes = await exportPdf(chosen, sources, useOptions.getState().options)
      download(bytes as Uint8Array<ArrayBuffer>, `${baseName(chosen, sources)}-extract.pdf`)
    }, 'Could not extract those pages. One of the files may be damaged.')

  // A blank page goes after the last selected page, or at the end.
  const addBlank = () =>
    build(async () => {
      const { pages, selected, addLoaded } = usePages.getState()
      const chosen = selectedInOrder(pages, selected)
      const at = chosen.length > 0 ? pages.indexOf(chosen[chosen.length - 1]) + 1 : pages.length
      const blank = await loadBlank()
      addLoaded(blank.sources, blank.pages, at)
    }, 'Could not add a blank page.')

  return (
    <div className="toolbar" role="toolbar" aria-label="Page actions">
      <p className="toolbar-count mono" aria-live="polite">
        {pageCount} {pageCount === 1 ? 'page' : 'pages'}
        {hasSelection && <span className="toolbar-selected"> · {selected.length} selected</span>}
      </p>

      <div className="toolbar-group">
        <Menu label="Select">
          <MenuItem onClick={store.selectAll}>Select all</MenuItem>
          <MenuItem onClick={store.clearSelection} disabled={!hasSelection}>
            Clear selection
          </MenuItem>
          <MenuDivider />
          <MenuItem onClick={() => store.selectParity('odd')}>Odd pages (1, 3, 5…)</MenuItem>
          <MenuItem onClick={() => store.selectParity('even')}>Even pages (2, 4, 6…)</MenuItem>
          <MenuItem onClick={store.invertSelection}>Invert selection</MenuItem>
        </Menu>

        <button
          type="button"
          className="btn"
          disabled={!hasSelection}
          onClick={() => store.rotate(selected, -90)}
        >
          Rotate left
        </button>
        <button
          type="button"
          className="btn"
          disabled={!hasSelection}
          onClick={() => store.rotate(selected, 90)}
        >
          Rotate right
        </button>
        <button
          type="button"
          className="btn"
          disabled={!hasSelection}
          onClick={() => store.remove(selected)}
        >
          Delete
        </button>

        <Menu label="Arrange">
          <MenuItem onClick={() => store.duplicate(selected)} disabled={!hasSelection}>
            Duplicate selected
          </MenuItem>
          <MenuItem onClick={addBlank} disabled={exporting}>
            Insert blank page
          </MenuItem>
          <MenuItem onClick={() => store.reverse(selected)} disabled={pageCount < 2}>
            {selected.length >= 2 ? 'Reverse selected pages' : 'Reverse all pages'}
          </MenuItem>
          <MenuDivider />
          <MenuItem onClick={extractSelected} disabled={!hasSelection || exporting}>
            Extract selected as new PDF
          </MenuItem>
          <MenuItem onClick={() => setReading(true)} disabled={pageCount === 0}>
            Make scans searchable (OCR)…
          </MenuItem>
        </Menu>
      </div>

      <div className="toolbar-group">
        <button type="button" className="btn" disabled={!canUndo} onClick={store.undo} title="Ctrl+Z">
          Undo
        </button>
        <button type="button" className="btn" disabled={!canRedo} onClick={store.redo} title="Ctrl+Y">
          Redo
        </button>
      </div>

      <div className="toolbar-group">
        <button
          type="button"
          className="btn"
          aria-pressed={finding}
          title="Find text in the pages (Ctrl+F)"
          onClick={() => (finding ? useSearch.getState().hide() : useSearch.getState().show())}
        >
          Find
        </button>
        <button
          type="button"
          className="btn"
          title="Page numbers, watermark and file details"
          onClick={() => setDocumenting(true)}
        >
          Document…
          {active > 0 && (
            <span className="btn-dot" role="img" aria-label={`${active} on`} />
          )}
        </button>
        <button
          type="button"
          className="btn"
          disabled={pageCount < 2}
          onClick={() => setSplitting(true)}
        >
          Split…
        </button>
        <button type="button" className="btn" onClick={() => setImaging(true)}>
          Images…
        </button>
        <button
          type="button"
          className="btn btn--primary"
          disabled={pageCount === 0 || exporting}
          onClick={saveAll}
        >
          {exporting ? 'Building…' : 'Download PDF'}
        </button>
      </div>

      <Suspense fallback={null}>
        {splitting && <SplitDialog open onClose={() => setSplitting(false)} />}
        {imaging && <ImagesDialog open onClose={() => setImaging(false)} />}
        {reading && <OcrDialog open onClose={() => setReading(false)} />}
        {documenting && <DocumentDialog open onClose={() => setDocumenting(false)} />}
      </Suspense>

      {finding && <FindBar />}

      {error && (
        <p className="toolbar-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
