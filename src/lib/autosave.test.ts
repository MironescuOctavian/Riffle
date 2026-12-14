import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePages } from '../store/pagesStore'
import { useSession } from '../store/sessionStore'
import type { PageItem, Source } from '../store/types'
import { snapshotOf, startAutosave } from './autosave'
import type { SessionDb } from './sessionDb'

const source = (id: string, extra: Partial<Source> = {}): Source => ({
  id,
  name: `${id}.pdf`,
  kind: 'pdf',
  bytes: new Uint8Array([1]),
  pageCount: 2,
  ...extra,
})
const page = (id: string, sourceId: string, pageIndex = 0): PageItem => ({ id, sourceId, pageIndex, rotation: 0 })

// A storage that only remembers what it was asked to do.
function fakeDb(existing = false) {
  const log: string[] = []
  let has = existing
  const writes: { pages: string[]; put: string[]; remove: string[]; files: number }[] = []
  const db: SessionDb = {
    summary: async () => (has ? { savedAt: 1, pages: 1, files: 1 } : null),
    load: async () => null,
    write: async (meta, put, remove) => {
      has = true
      log.push('write')
      writes.push({ pages: meta.pages.map((p) => p.id), put: put.map((s) => s.id), remove, files: meta.files })
    },
    clear: async () => {
      has = false
      log.push('clear')
    },
  }
  return { db, log, writes }
}

const reset = () => {
  usePages.setState({ sources: {}, pages: [], selected: [], past: [], future: [] })
  useSession.setState({ enabled: true, status: 'ready', saved: null, failed: false })
}

beforeEach(() => {
  vi.useFakeTimers()
  reset()
})
afterEach(() => vi.useRealTimers())

const add = (sources: Source[], pages: PageItem[]) => usePages.getState().addLoaded(sources, pages)

describe('what is kept', () => {
  it('leaves out files opened with a password, and their pages', () => {
    const open = source('open')
    const locked = source('locked', { decrypted: true })
    const out = snapshotOf(
      [page('p1', 'open'), page('p2', 'locked'), page('p3', 'open', 1)],
      { open, locked },
    )
    expect(out.pages.map((p) => p.id)).toEqual(['p1', 'p3'])
    expect(out.sources.map((s) => s.id)).toEqual(['open'])
  })

  it('keeps each file once, however many pages use it', () => {
    const a = source('a')
    const out = snapshotOf([page('p1', 'a'), page('p2', 'a', 1)], { a })
    expect(out.sources).toHaveLength(1)
  })
})

describe('autosave', () => {
  it('writes a moment after a change, not on every one', async () => {
    const { db, writes } = fakeDb()
    const stop = startAutosave(db, 1000)

    add([source('a')], [page('p1', 'a')])
    await vi.advanceTimersByTimeAsync(500)
    usePages.getState().rotate(['p1'], 90)
    await vi.advanceTimersByTimeAsync(900)
    expect(writes).toHaveLength(0)

    await vi.advanceTimersByTimeAsync(200)
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({ pages: ['p1'], put: ['a'], files: 1 })
    stop()
  })

  it('writes a file only once, and drops it when no page uses it', async () => {
    const { db, writes } = fakeDb()
    const stop = startAutosave(db, 100)

    add([source('a'), source('b')], [page('p1', 'a'), page('p2', 'b')])
    await vi.advanceTimersByTimeAsync(150)
    usePages.getState().rotate(['p1'], 90)
    await vi.advanceTimersByTimeAsync(150)
    usePages.getState().remove(['p2'])
    await vi.advanceTimersByTimeAsync(150)

    expect(writes.map((w) => w.put)).toEqual([['a', 'b'], [], []])
    expect(writes.map((w) => w.remove)).toEqual([[], [], ['b']])
    stop()
  })

  it('deletes what was kept once every page is gone', async () => {
    const { db, log } = fakeDb()
    const stop = startAutosave(db, 100)
    add([source('a')], [page('p1', 'a')])
    await vi.advanceTimersByTimeAsync(150)
    usePages.getState().remove(['p1'])
    await vi.advanceTimersByTimeAsync(150)
    expect(log).toEqual(['write', 'clear'])
    stop()
  })

  it('keeps nothing from a password-protected file', async () => {
    const { db, writes, log } = fakeDb()
    const stop = startAutosave(db, 100)
    add([source('locked', { decrypted: true })], [page('p1', 'locked')])
    await vi.advanceTimersByTimeAsync(150)
    expect(writes).toHaveLength(0)
    expect(log).toEqual([])
    stop()
  })

  it('does not write over an earlier session before the person has chosen', async () => {
    const { db, writes } = fakeDb(true)
    useSession.setState({ status: 'waiting', saved: { savedAt: 1, pages: 1, files: 1 } })
    const stop = startAutosave(db, 100)

    add([source('a')], [page('p1', 'a')])
    await vi.advanceTimersByTimeAsync(300)
    expect(writes).toHaveLength(0)

    // Once they have decided, the work that was waiting is saved.
    useSession.getState().settle()
    await vi.advanceTimersByTimeAsync(150)
    expect(writes).toHaveLength(1)
    stop()
  })

  it('saves nothing while autosave is off, and removes what was kept when it is turned off', async () => {
    const { db, writes, log } = fakeDb()
    const stop = startAutosave(db, 100)
    add([source('a')], [page('p1', 'a')])
    await vi.advanceTimersByTimeAsync(150)
    expect(writes).toHaveLength(1)

    useSession.getState().setEnabled(false)
    await vi.advanceTimersByTimeAsync(150)
    expect(log).toEqual(['write', 'clear'])

    usePages.getState().rotate(['p1'], 90)
    await vi.advanceTimersByTimeAsync(150)
    expect(writes).toHaveLength(1)

    // Turned back on, it starts again with everything.
    useSession.getState().setEnabled(true)
    await vi.advanceTimersByTimeAsync(150)
    expect(writes).toHaveLength(2)
    expect(writes[1].put).toEqual(['a'])
    stop()
  })

  it('reports a failed write and recovers on the next one', async () => {
    const { db } = fakeDb()
    let fail = true
    const write = db.write
    db.write = async (...args) => {
      if (fail) throw new Error('full')
      return write(...args)
    }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const stop = startAutosave(db, 100)

    add([source('a')], [page('p1', 'a')])
    await vi.advanceTimersByTimeAsync(150)
    expect(useSession.getState().failed).toBe(true)

    fail = false
    usePages.getState().rotate(['p1'], 90)
    await vi.advanceTimersByTimeAsync(150)
    expect(useSession.getState().failed).toBe(false)
    stop()
  })

  it('stops reacting once stopped', async () => {
    const { db, writes } = fakeDb()
    const stop = startAutosave(db, 100)
    stop()
    add([source('a')], [page('p1', 'a')])
    await vi.advanceTimersByTimeAsync(300)
    expect(writes).toHaveLength(0)
  })
})
