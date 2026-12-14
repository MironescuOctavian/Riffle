import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import type { PageItem, Source } from '../store/types'
import { openSessionDb } from './sessionDb'

const source = (id: string, bytes: number[]): Source => ({
  id,
  name: `${id}.pdf`,
  kind: 'pdf',
  bytes: new Uint8Array(bytes),
  pageCount: 2,
})
const page = (id: string, sourceId: string, pageIndex = 0): PageItem => ({ id, sourceId, pageIndex, rotation: 0 })

// A fresh, empty browser storage for every test.
const fresh = () => openSessionDb(new IDBFactory())

describe('the session database', () => {
  it('has nothing in it to begin with', async () => {
    const db = fresh()
    expect(await db.summary()).toBeNull()
    expect(await db.load()).toBeNull()
  })

  it('keeps the pages and the files, bytes intact', async () => {
    const db = fresh()
    const pages = [{ ...page('p1', 'a'), rotation: 90 as const, marks: [] }, page('p2', 'b', 1)]
    await db.write({ savedAt: 1000, pages, files: 2 }, [source('a', [1, 2, 3]), source('b', [9])], [])

    const loaded = await db.load()
    expect(loaded?.savedAt).toBe(1000)
    expect(loaded?.pages).toEqual(pages)
    expect(loaded?.sources.map((s) => [s.id, [...s.bytes]])).toEqual([
      ['a', [1, 2, 3]],
      ['b', [9]],
    ])
  })

  it('summarises without needing the files', async () => {
    const db = fresh()
    await db.write({ savedAt: 5, pages: [page('p1', 'a'), page('p2', 'a', 1)], files: 1 }, [source('a', [1])], [])
    expect(await db.summary()).toEqual({ savedAt: 5, pages: 2, files: 1 })
  })

  it('adds and drops files while replacing the page list', async () => {
    const db = fresh()
    await db.write({ savedAt: 1, pages: [page('p1', 'a')], files: 1 }, [source('a', [1])], [])
    await db.write({ savedAt: 2, pages: [page('p2', 'b')], files: 1 }, [source('b', [2])], ['a'])

    const loaded = await db.load()
    expect(loaded?.sources.map((s) => s.id)).toEqual(['b'])
    expect(loaded?.pages.map((p) => p.id)).toEqual(['p2'])
  })

  it('clears everything', async () => {
    const db = fresh()
    await db.write({ savedAt: 1, pages: [page('p1', 'a')], files: 1 }, [source('a', [1])], [])
    await db.clear()
    expect(await db.summary()).toBeNull()
    expect((await db.load()) ?? 'none').toBe('none')
  })

  it('shares nothing between two storages', async () => {
    const one = fresh()
    const other = fresh()
    await one.write({ savedAt: 1, pages: [page('p1', 'a')], files: 1 }, [source('a', [1])], [])
    expect(await other.summary()).toBeNull()
  })
})
