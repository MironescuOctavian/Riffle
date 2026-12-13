import { useEffect, useMemo } from 'react'
import { getPageText } from '../lib/pageText'
import { findRanges, foldQuery, type Range } from '../lib/search'
import { yieldToBrowser } from '../lib/yieldToBrowser'
import { usePages } from '../store/pagesStore'
import { pageKey, useSearch } from '../store/searchStore'
import { useViewer } from '../store/viewerStore'
import './FindBar.css'

// How many pages are read between updates of the counts.
const BATCH = 25

// The search box under the toolbar. It reads the text of every page once,
// keeps it, and shows which pages match as the query changes.
export function FindBar() {
  const query = useSearch((s) => s.query)
  const results = useSearch((s) => s.results)
  const pages = usePages((s) => s.pages)

  // Searching starts over only when the query or the set of source pages
  // changes, not when pages are only moved or turned.
  const keys = useMemo(() => [...new Set(pages.map(pageKey))].join('|'), [pages])

  useEffect(() => {
    const needle = query
    if (foldQuery(needle) === '') return

    let cancelled = false
    async function run() {
      const unique = new Map(usePages.getState().pages.map((p) => [pageKey(p), p]))
      const hits = new Map<string, Range[]>()
      let noText = 0
      let read = 0

      for (const [key, page] of unique) {
        if (cancelled) return
        try {
          const text = await getPageText(page.sourceId, page.pageIndex)
          if (text.text.trim() === '') noText++
          else {
            const found = findRanges(text.text, needle)
            if (found.length > 0) hits.set(key, found)
          }
        } catch {
          // A page that cannot be read has no text to search.
          noText++
        }
        if (++read % BATCH === 0) {
          useSearch.getState().setResults({ query: needle, hits: new Map(hits), noText, done: false })
          await yieldToBrowser()
        }
      }
      if (!cancelled) useSearch.getState().setResults({ query: needle, hits, noText, done: true })
    }
    void run()

    return () => {
      cancelled = true
    }
  }, [query, keys])

  const searching = foldQuery(query) !== ''
  const matching = pages.filter((p) => results.hits.has(pageKey(p)))
  const total = matching.reduce((sum, p) => sum + (results.hits.get(pageKey(p))?.length ?? 0), 0)

  let status = 'Type a word or phrase to find the pages that have it.'
  if (searching && !results.done) status = 'Searching…'
  else if (searching && matching.length === 0) status = 'No page has that.'
  else if (searching) {
    status = `${total} ${total === 1 ? 'match' : 'matches'} on ${matching.length} ${matching.length === 1 ? 'page' : 'pages'}`
  }

  return (
    <div className="findbar" role="search">
      <input
        id="find-input"
        type="search"
        className="field findbar-input"
        placeholder="Find in pages"
        aria-label="Find text in the pages"
        value={query}
        autoFocus
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => useSearch.getState().setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            useSearch.getState().hide()
          } else if (e.key === 'Enter' && matching.length > 0) {
            e.preventDefault()
            useViewer.getState().open(matching[0].id)
          }
        }}
      />
      <p className="findbar-status mono" aria-live="polite">
        {status}
      </p>
      <button
        type="button"
        className="btn"
        disabled={matching.length === 0}
        onClick={() => usePages.getState().select(matching.map((p) => p.id))}
        title="Select every page that matches, to extract, rotate or delete them"
      >
        Select {matching.length > 0 ? matching.length : ''} {matching.length === 1 ? 'page' : 'pages'}
      </button>
      <button type="button" className="btn" onClick={() => useSearch.getState().hide()}>
        Close
      </button>

      {searching && results.done && results.noText > 0 && (
        <p className="findbar-note">
          {results.noText} {results.noText === 1 ? 'page has' : 'pages have'} no text to search,
          such as scans or photos.
        </p>
      )}
    </div>
  )
}
