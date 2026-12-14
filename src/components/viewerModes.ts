import type { Mark, ShapeKind } from '../store/types'
import type { Point } from '../lib/marks'

// The shape tools are named after the shape they make.
export type Mode = 'select' | 'text' | 'draw' | ShapeKind | 'sign' | 'crop'

export const isShapeMode = (mode: Mode): mode is ShapeKind =>
  mode === 'highlight' || mode === 'box' || mode === 'arrow' || mode === 'redact'

export const MODES: { mode: Mode; label: string }[] = [
  { mode: 'select', label: 'Select' },
  { mode: 'text', label: 'Text' },
  { mode: 'draw', label: 'Draw' },
  { mode: 'highlight', label: 'Highlight' },
  { mode: 'box', label: 'Box' },
  { mode: 'arrow', label: 'Arrow' },
  { mode: 'redact', label: 'Redact' },
  { mode: 'sign', label: 'Sign' },
  { mode: 'crop', label: 'Crop' },
]

export const HINTS: Record<Mode, string> = {
  select: 'Click a mark to select it and drag to move it. Double-click text to edit it.',
  text: 'Click on the page and type. Enter finishes, Shift+Enter starts a new line, Esc cancels.',
  draw: 'Draw on the page with the mouse, a pen or a finger.',
  highlight: 'Drag over text to highlight it.',
  box: 'Drag to draw a box around something.',
  arrow: 'Drag from where the arrow starts to what it points at.',
  redact: 'Drag over what should be removed. When you download, the page becomes a picture, so the text under the box is gone for good.',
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
// A shape being dragged out, between the point it started at and the pointer.
export type ShapeDrag = { shape: ShapeKind; from: Point; to: Point }

export type Gesture = { kind: 'draw' } | { kind: 'shape' } | { kind: 'move'; id: string; from: Point }

export function withPatch(mark: Mark, patch: Adjust['patch']): Mark {
  if (mark.kind === 'text') return patch.size === undefined ? mark : { ...mark, size: patch.size }
  return patch.width === undefined ? mark : { ...mark, width: patch.width }
}
