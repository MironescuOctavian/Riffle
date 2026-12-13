import './DropOverlay.css'

// Covers the page while a file is being dragged over it. It ignores the
// pointer so the drop itself still reaches the window.
export function DropOverlay({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <div className="drop-overlay" aria-hidden="true">
      <div className="drop-overlay-card">
        <p>Drop PDFs or images to add them</p>
      </div>
    </div>
  )
}
