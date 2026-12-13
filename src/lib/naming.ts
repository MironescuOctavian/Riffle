import type { PageItem, Source } from '../store/types'

type Sources = Record<string, Source>

// Blank pages are added by hand and say nothing about where the document
// came from, so they are ignored when deciding what to call the output or
// whether pages come from several files.
export function contentSourceIds(pages: PageItem[], sources: Sources): string[] {
  return [...new Set(pages.map((p) => p.sourceId))].filter(
    (id) => sources[id]?.kind !== 'blank',
  )
}

// What to call the output: the original name for a single file,
// "merged" when several went in.
export function baseName(pages: PageItem[], sources: Sources): string {
  const ids = contentSourceIds(pages, sources)
  if (ids.length === 0) return 'document'
  if (ids.length === 1) return sources[ids[0]].name.replace(/\.[^./\\]+$/, '')
  return 'merged'
}

export function suggestedName(pages: PageItem[], sources: Sources): string {
  const single = contentSourceIds(pages, sources).length === 1
  const base = baseName(pages, sources)
  return single ? `${base}-edited.pdf` : `${base}.pdf`
}
