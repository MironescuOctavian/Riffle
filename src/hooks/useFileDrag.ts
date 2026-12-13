import { useEffect, useRef, useState } from 'react'

/**
 * Accepts files dropped anywhere on the window and says whether a file
 * drag is currently over the page, so the UI can show a drop target.
 *
 * dragenter and dragleave fire for every element the pointer crosses, so
 * a counter is needed to know when the drag has really left the window.
 */
export function useFileDrag(onFiles: (files: File[]) => void) {
  const [dragging, setDragging] = useState(false)
  const handler = useRef(onFiles)

  useEffect(() => {
    handler.current = onFiles
  })

  useEffect(() => {
    let depth = 0
    const carriesFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false

    const enter = (e: DragEvent) => {
      if (!carriesFiles(e)) return
      depth++
      setDragging(true)
    }
    const over = (e: DragEvent) => {
      // Without this the browser opens the dropped file instead.
      if (carriesFiles(e)) e.preventDefault()
    }
    const leave = (e: DragEvent) => {
      if (!carriesFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const drop = (e: DragEvent) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      handler.current(Array.from(e.dataTransfer?.files ?? []))
    }

    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  return dragging
}
