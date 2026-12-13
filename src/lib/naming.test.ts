import { describe, expect, it } from 'vitest'
import type { PageItem, Source, SourceKind } from '../store/types'
import { baseName, contentSourceIds, suggestedName } from './naming'

const source = (id: string, name: string, kind: SourceKind = 'pdf'): Source => ({
  id,
  name,
  kind,
  bytes: new Uint8Array(),
  pageCount: 1,
})

const page = (sourceId: string): PageItem => ({
  id: crypto.randomUUID(),
  sourceId,
  pageIndex: 0,
  rotation: 0,
})

describe('naming', () => {
  const a = source('a', 'Report.PDF')
  const b = source('b', 'b.pdf')
  const blank = source('x', 'Blank page', 'blank')
  const photo = source('p', 'holiday.photo.jpg', 'image')
  const sources = { a, b, x: blank, p: photo }

  it('names a single-file edit after the original', () => {
    expect(suggestedName([page('a')], sources)).toBe('Report-edited.pdf')
  })

  it('strips any extension, not just .pdf', () => {
    expect(baseName([page('p')], sources)).toBe('holiday.photo')
  })

  it('calls a multi-file result merged', () => {
    expect(suggestedName([page('a'), page('b')], sources)).toBe('merged.pdf')
  })

  it('does not let blank pages change the name', () => {
    expect(suggestedName([page('a'), page('x'), page('a')], sources)).toBe('Report-edited.pdf')
    expect(contentSourceIds([page('a'), page('x')], sources)).toEqual(['a'])
  })

  it('has a fallback when there is nothing but blank pages', () => {
    expect(suggestedName([page('x')], sources)).toBe('document.pdf')
  })
})
