import { useEffect } from 'react'
import { usePages } from '../store/pagesStore'
import { useSearch } from '../store/searchStore'

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) &&
    // Our own page checkboxes are inputs too, but they are not text fields.
    !(target instanceof HTMLInputElement && target.type === 'checkbox')
  )
}

export function useShortcuts() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const state = usePages.getState()
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const dialogOpen = document.querySelector('dialog[open]') !== null

      // Find takes over the browser's own when there are pages to search,
      // even from inside the find box itself.
      if (mod && key === 'f' && !dialogOpen && state.pages.length > 0) {
        e.preventDefault()
        useSearch.getState().show()
        document.getElementById('find-input')?.focus()
        return
      }

      if (isTyping(e.target)) return

      // With a dialog open, only undo and redo reach through to the pages
      // behind it. Delete, Select all and Escape belong to the dialog.
      if (dialogOpen && !(mod && (key === 'z' || key === 'y'))) return

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault()
        state.undo()
      } else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault()
        state.redo()
      } else if (mod && key === 'a') {
        e.preventDefault()
        state.selectAll()
      } else if (key === 'escape') {
        state.clearSelection()
      } else if ((key === 'delete' || key === 'backspace') && state.selected.length > 0) {
        e.preventDefault()
        state.remove(state.selected)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
