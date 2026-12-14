import type { Mark, ShapeKind } from '../store/types'
import type { Point } from '../lib/marks'

// The shape tools are named after the shape they make.
export type Mode = 'select' | 'text' | 'draw' | ShapeKind | 'sign' | 'crop'

export const isShapeMode = (mode: Mode): mode is ShapeKind =>
  mode === 'highlight' || mode === 'box' || mode === 'arrow' || mode === 'redact'

// The order of the tools. Their names and hints are in the language files, under viewer.modes and viewer.hints.
export const MODES: Mode[] = ['select', 'text', 'draw', 'highlight', 'box', 'arrow', 'redact', 'sign', 'crop']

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
