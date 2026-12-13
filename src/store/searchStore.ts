import { create } from 'zustand'
import type { Range } from '../lib/search'
import type { PageItem } from './types'

/** A page of a source, which duplicates of a page in the grid share. */
export const pageKey = (page: Pick<PageItem, 'sourceId' | 'pageIndex'>) =>
  `${page.sourceId}:${page.pageIndex}`

export type SearchResults = {
  // The query these are for. Results of an older query are never shown.
  query: string
  // Matches by page key. Pages without a match are not in it.
  hits: Map<string, Range[]>
  // Pages that were read and had no text in them, such as scans.
  noText: number
  done: boolean
}

const NONE: SearchResults = { query: '', hits: new Map(), noText: 0, done: false }

// The find bar's state. It is only about what is on screen, so it stays out
// of the page store and out of undo.
type SearchState = {
  open: boolean
  query: string
  results: SearchResults
  show: () => void
  hide: () => void
  setQuery: (query: string) => void
  setResults: (results: SearchResults) => void
}

export const useSearch = create<SearchState>((set, get) => ({
  open: false,
  query: '',
  results: NONE,

  show: () => set({ open: true }),
  hide: () => set({ open: false, query: '', results: NONE }),

  // A new query starts from nothing, so the old marks vanish at once.
  setQuery: (query) => set({ query, results: { ...NONE, query } }),

  setResults: (results) => {
    if (results.query === get().query) set({ results })
  },
}))

/** How the grid and the viewer see the search: matches on one page. */
export function useMatches(page: Pick<PageItem, 'sourceId' | 'pageIndex'>): Range[] | undefined {
  return useSearch((s) => s.results.hits.get(pageKey(page)))
}
