import { useRef, type RefObject } from 'react'
import { dragCrop, type Handle } from '../lib/crop'
import type { Crop } from '../store/types'

const HANDLES: { handle: Exclude<Handle, 'move'>; label: string }[] = [
  { handle: 'nw', label: 'top left corner' },
  { handle: 'n', label: 'top edge' },
  { handle: 'ne', label: 'top right corner' },
  { handle: 'e', label: 'right edge' },
  { handle: 'se', label: 'bottom right corner' },
  { handle: 's', label: 'bottom edge' },
  { handle: 'sw', label: 'bottom left corner' },
  { handle: 'w', label: 'left edge' },
]

type Props = {
  // The crop as it looks on the page on screen.
  crop: Crop
  // The element the page is drawn in, which the crop is measured against.
  frame: RefObject<HTMLDivElement | null>
  // Called while a handle is being dragged, and with null when it stops.
  onLive: (crop: Crop | null) => void
  onCommit: (crop: Crop) => void
}

// The frame, the dimmed outside and the handles that make up the crop tool.
export function CropOverlay({ crop, frame, onLive, onCommit }: Props) {
  const drag = useRef<{ handle: Handle; start: Crop; rect: DOMRect; x: number; y: number } | null>(null)

  const begin = (handle: Handle) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || !frame.current) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      handle,
      start: crop,
      rect: frame.current.getBoundingClientRect(),
      x: e.clientX,
      y: e.clientY,
    }
  }

  const dragged = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return null
    return dragCrop(d.start, d.handle, (e.clientX - d.x) / d.rect.width, (e.clientY - d.y) / d.rect.height)
  }

  const move = (e: React.PointerEvent) => {
    const next = dragged(e)
    if (next) onLive(next)
  }

  const end = (e: React.PointerEvent) => {
    const next = dragged(e)
    drag.current = null
    onLive(null)
    if (next) onCommit(next)
  }

  const cancel = () => {
    drag.current = null
    onLive(null)
  }

  const nudge = (handle: Handle) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01
    const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
    const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
    if (dx === 0 && dy === 0) return
    // Arrow keys on a handle move the handle, not the page.
    e.preventDefault()
    e.stopPropagation()
    onCommit(dragCrop(crop, handle, dx, dy))
  }

  const pct = (n: number) => `${n * 100}%`

  return (
    <>
      <i className="crop-dim" style={{ top: 0, left: 0, right: 0, height: pct(crop.top) }} />
      <i className="crop-dim" style={{ bottom: 0, left: 0, right: 0, height: pct(crop.bottom) }} />
      <i
        className="crop-dim"
        style={{ top: pct(crop.top), bottom: pct(crop.bottom), left: 0, width: pct(crop.left) }}
      />
      <i
        className="crop-dim"
        style={{ top: pct(crop.top), bottom: pct(crop.bottom), right: 0, width: pct(crop.right) }}
      />

      <div
        className="crop-rect"
        style={{
          left: pct(crop.left),
          top: pct(crop.top),
          right: pct(crop.right),
          bottom: pct(crop.bottom),
        }}
        onPointerDown={begin('move')}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={cancel}
      >
        {HANDLES.map(({ handle, label }) => (
          <button
            key={handle}
            type="button"
            className={`crop-handle crop-handle--${handle}`}
            aria-label={`Crop ${label}`}
            onPointerDown={begin(handle)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={cancel}
            onKeyDown={nudge(handle)}
          />
        ))}
      </div>
    </>
  )
}
