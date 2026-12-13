import { beforeEach, describe, expect, it } from 'vitest'
import { pageKey, useSearch } from './searchStore'

beforeEach(() => useSearch.getState().hide())

const results = (query: string) => ({
  query,
  hits: new Map([['a:0', [{ start: 0, end: 1 }]]]),
  noText: 1,
  done: true,
})

describe('search store', () => {
  it('keys a page by its source and position, so copies share a key', () => {
    expect(pageKey({ sourceId: 'a', pageIndex: 3 })).toBe('a:3')
  })

  it('clears the old results as soon as the query changes', () => {
    useSearch.getState().setQuery('one')
    useSearch.getState().setResults(results('one'))
    expect(useSearch.getState().results.hits.size).toBe(1)

    useSearch.getState().setQuery('one t')
    expect(useSearch.getState().results.hits.size).toBe(0)
    expect(useSearch.getState().results.done).toBe(false)
  })

  it('ignores results that arrive for a query that is gone', () => {
    useSearch.getState().setQuery('new')
    useSearch.getState().setResults(results('old'))
    expect(useSearch.getState().results.hits.size).toBe(0)
  })

  it('forgets everything when the bar is closed', () => {
    useSearch.getState().show()
    useSearch.getState().setQuery('x')
    useSearch.getState().hide()
    expect(useSearch.getState()).toMatchObject({ open: false, query: '' })
  })
})
