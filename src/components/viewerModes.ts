import type { Mark } from '../store/types'
import type { Point } from '../lib/marks'

export type Mode = 'select' | 'text' | 'draw' | 'sign' | 'crop'

export const MODES: { mode: Mode; label: string }[] = [
  { mode: 'select', label: 'Select' },
  { mode: 'text', label: 'Text' },
  { mode: 'draw', label: 'Draw' },
  { mode: 'sign', label: 'Sign' },
  { mode: 'crop', label: 'Crop' },
]

export const HINTS: Record<Mode, string> = {
  select: 'Click a mark to select it and drag to move it. Double-click text to edit it.',
  text: 'Click on the page and type. Enter finishes, Shift+Enter starts a new line, Esc cancels.',
  draw: 'Draw on the page with the mouse, a pen or a finger.',
  sign: 'Click the page where the signature should go. You can move and resize it afterwards.',
  crop: 'Drag the edges, the corners or the frame. With a handle focused, the arrow keys move it (Shift for bigger steps).',
}

// Text being typed, either into a new mark or over an existing one.
export type Edit = {
  pageId: string
  // The mark being edited, or null for a new one.
  markId: string | null
  x: number
  y: number
  text: string
  size: number
  color: string
}

// A size being changed with the slider. `width` is in points for a drawing
// and a fraction of the page for a signature.
export type Adjust = { id: string; patch: { size?: number; width?: number } }

// What a pointer drag on the page is doing.
export type Gesture = { kind: 'draw' } | { kind: 'move'; id: string; from: Point }

export function withPatch(mark: Mark, patch: Adjust['patch']): Mark {
  if (mark.kind === 'text') return patch.size === undefined ? mark : { ...mark, size: patch.size }
  return patch.width === undefined ? mark : { ...mark, width: patch.width }
}
