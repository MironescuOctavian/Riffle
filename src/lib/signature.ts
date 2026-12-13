import type { SignMark } from '../store/types'
import type { Point } from './marks'

/** A signature as it is saved: strokes relative to their own bounding box. */
export type Signature = Pick<SignMark, 'strokes' | 'ratio' | 'ink'>

const KEY = 'riffle:signature'

// A signature this much taller than wide (or the other way round) is
// something other than a signature, most likely a stray dot.
const LIMITS = { ratio: { min: 0.02, max: 5 }, ink: { min: 0.001, max: 0.2 } }

/**
 * Turns strokes drawn on a pad, in pad pixels, into a signature: cut down to
 * the ink that was drawn and scaled to fit a box of 0 to 1 across. `pen` is
 * the thickness of the line in the same pixels. Returns null for an empty pad.
 */
export function makeSignature(strokes: Point[][], pen: number): Signature | null {
  const points = strokes.flat()
  if (points.length === 0) return null

  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  // At least a pen's width, so a dot or a straight line has a box to live in.
  const width = Math.max(Math.max(...xs) - left, pen)
  const height = Math.max(Math.max(...ys) - top, pen)

  return {
    strokes: strokes
      .filter((s) => s.length > 0)
      .map((s) => s.map(([x, y]): Point => [(x - left) / width, (y - top) / height])),
    ratio: height / width,
    ink: pen / width,
  }
}

const isPoint = (p: unknown): p is Point =>
  Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n))

/** Checks something read back from storage, which could be anything. */
export function parseSignature(raw: unknown): Signature | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { strokes, ratio, ink } = raw as Record<string, unknown>
  if (typeof ratio !== 'number' || typeof ink !== 'number') return null
  if (ratio < LIMITS.ratio.min || ratio > LIMITS.ratio.max) return null
  if (ink < LIMITS.ink.min || ink > LIMITS.ink.max) return null
  if (!Array.isArray(strokes) || strokes.length === 0 || strokes.length > 500) return null
  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || stroke.length === 0 || stroke.length > 5000) return null
    if (!stroke.every(isPoint)) return null
  }
  return { strokes: strokes as Point[][], ratio, ink }
}

// Storage can be missing or full, or blocked in private windows. A
// signature is a convenience, so failing to save it is not an error.
export function loadSignature(): Signature | null {
  try {
    const text = localStorage.getItem(KEY)
    return text ? parseSignature(JSON.parse(text)) : null
  } catch {
    return null
  }
}

export function saveSignature(signature: Signature | null) {
  try {
    if (signature) localStorage.setItem(KEY, JSON.stringify(signature))
    else localStorage.removeItem(KEY)
  } catch {
    // Not saved, still usable for this visit.
  }
}

/** A signature placed on a page with its centre at the given point. */
export function placeSignature(
  signature: Signature,
  at: Point,
  width: number,
  color: string,
  page: { width: number; height: number },
  id: string,
): SignMark {
  const height = (width * page.width * signature.ratio) / page.height
  return {
    id,
    kind: 'sign',
    // Kept on the page, as long as it fits.
    x: Math.max(0, Math.min(1 - width, at[0] - width / 2)),
    y: Math.max(0, Math.min(1 - height, at[1] - height / 2)),
    width,
    ratio: signature.ratio,
    strokes: signature.strokes,
    ink: signature.ink,
    color,
  }
}
