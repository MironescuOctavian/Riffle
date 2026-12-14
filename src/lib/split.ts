import i18n from '../i18n'

export type SplitMode =
  | { kind: 'each' }
  | { kind: 'every'; size: number }
  | { kind: 'ranges'; text: string }

// Each group is a list of positions in the current page order, 0-based.
export type SplitPlan = { ok: true; groups: number[][] } | { ok: false; error: string }

const span = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

export function planSplit(pageCount: number, mode: SplitMode): SplitPlan {
  if (pageCount === 0) return { ok: false, error: i18n.t('split.errors.none') }

  switch (mode.kind) {
    case 'each':
      return { ok: true, groups: span(0, pageCount - 1).map((i) => [i]) }

    case 'every': {
      const { size } = mode
      if (!Number.isInteger(size) || size < 1) {
        return { ok: false, error: i18n.t('split.errors.size') }
      }
      const groups: number[][] = []
      for (let start = 0; start < pageCount; start += size) {
        groups.push(span(start, Math.min(start + size, pageCount) - 1))
      }
      return { ok: true, groups }
    }

    case 'ranges':
      return parseRanges(mode.text, pageCount)
  }
}

// "1-3, 5, 7-9" becomes three files. Page numbers are as shown in the grid.
function parseRanges(text: string, pageCount: number): SplitPlan {
  const parts = text
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter(Boolean)

  if (parts.length === 0) {
    return { ok: false, error: i18n.t('split.errors.empty') }
  }

  const groups: number[][] = []
  for (const part of parts) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part)
    if (!match) return { ok: false, error: i18n.t('split.errors.invalid', { part }) }

    const from = Number(match[1])
    const to = match[2] === undefined ? from : Number(match[2])

    if (from < 1 || to < 1 || from > pageCount || to > pageCount) {
      return { ok: false, error: i18n.t('split.errors.outside', { part, count: pageCount }) }
    }
    if (to < from) return { ok: false, error: i18n.t('split.errors.backwards', { part }) }

    groups.push(span(from - 1, to - 1))
  }
  return { ok: true, groups }
}

// File names for each group, unique so a ZIP never has two entries with
// the same name (which can happen when ranges overlap or repeat).
export function splitFileNames(base: string, groups: number[][]): string[] {
  const used = new Map<string, number>()

  return groups.map((group) => {
    const first = group[0] + 1
    const last = group[group.length - 1] + 1
    const label = first === last ? `page-${first}` : `pages-${first}-${last}`
    const name = `${base}-${label}`

    const seen = used.get(name) ?? 0
    used.set(name, seen + 1)
    return seen === 0 ? `${name}.pdf` : `${name}-${seen + 1}.pdf`
  })
}
