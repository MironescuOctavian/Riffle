import { useEffect } from 'react'
import { usePages } from '../store/pagesStore'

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
      if (isTyping(e.target)) return
      const state = usePages.getState()
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()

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
