import { describe, expect, it } from 'vitest'
import { findRanges, foldQuery } from './search'

const around = (text: string, query: string) =>
  findRanges(text, query).map((r) => text.slice(r.start, r.end))

describe('findRanges', () => {
  it('finds every occurrence, ignoring case', () => {
    expect(around('Invoice no. 1, invoice no. 2', 'INVOICE')).toEqual(['Invoice', 'invoice'])
  })

  it('does not count overlapping occurrences twice', () => {
    expect(findRanges('aaaa', 'aa')).toHaveLength(2)
  })

  it('ignores accents in either direction', () => {
    expect(around('Ședință la ora 5, ședință nouă', 'sedinta')).toEqual(['Ședință', 'ședință'])
    expect(around('cafe', 'café')).toEqual(['cafe'])
  })

  it('matches a phrase across line breaks and extra spaces', () => {
    const text = 'Terms of\nservice  and   privacy'
    expect(around(text, 'of service and')).toEqual(['of\nservice  and'])
  })

  it('traces the range back to the original text', () => {
    const text = 'x  İstanbul'
    const [range] = findRanges(text, 'istanbul')
    expect(text.slice(range.start, range.end)).toBe('İstanbul')
  })

  it('finds nothing for an empty or blank query', () => {
    expect(findRanges('something', '')).toEqual([])
    expect(findRanges('something', '   ')).toEqual([])
  })

  it('finds nothing when the text is not there, or the text is empty', () => {
    expect(findRanges('something', 'else')).toEqual([])
    expect(findRanges('', 'a')).toEqual([])
  })

  it('treats the query as plain text, not a pattern', () => {
    expect(around('a.c abc (x)', 'a.c')).toEqual(['a.c'])
    expect(around('f(x) = 1', '(x)')).toEqual(['(x)'])
  })

  it('caps how many it reports for one page', () => {
    expect(findRanges('a '.repeat(2000), 'a').length).toBe(500)
  })
})

describe('foldQuery', () => {
  it('trims and folds', () => {
    expect(foldQuery('  Șoseaua   Mare ')).toBe('soseaua mare')
    expect(foldQuery('   ')).toBe('')
  })
})
