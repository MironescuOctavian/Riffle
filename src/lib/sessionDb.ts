import type { PageItem, Source } from '../store/types'

/** What is kept between visits: the page list and the files it points at. */
export type Snapshot = { savedAt: number; pages: PageItem[]; sources: Source[] }

/** What the restore prompt needs to know, without reading the files. */
export type Summary = { savedAt: number; pages: number; files: number }

type MetaRecord = { key: 'session'; savedAt: number; pageCount: number; files: number; pages: PageItem[] }

export type SessionDb = {
  summary(): Promise<Summary | null>
  load(): Promise<Snapshot | null>
  /** Writes the page list, adds `put` and drops `remove`, all or nothing. */
  write(meta: { savedAt: number; pages: PageItem[]; files: number }, put: Source[], remove: string[]): Promise<void>
  clear(): Promise<void>
}

const NAME = 'riffle'
const SOURCES = 'sources'
const META = 'meta'

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('The transaction was cancelled'))
  })

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** The session in this browser's IndexedDB. Nothing leaves the device. */
export function openSessionDb(factory: IDBFactory = indexedDB): SessionDb {
  let opened: Promise<IDBDatabase> | undefined
  const db = () =>
    (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(NAME, 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore(SOURCES, { keyPath: 'id' })
        request.result.createObjectStore(META, { keyPath: 'key' })
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      // A failed open is tried again next time rather than remembered.
    }).catch((err) => {
      opened = undefined
      throw err
    }))

  async function meta(): Promise<MetaRecord | undefined> {
    const tx = (await db()).transaction(META, 'readonly')
    return result(tx.objectStore(META).get('session') as IDBRequest<MetaRecord | undefined>)
  }

  return {
    async summary() {
      const record = await meta()
      return record ? { savedAt: record.savedAt, pages: record.pageCount, files: record.files } : null
    },

    async load() {
      const record = await meta()
      if (!record) return null
      const tx = (await db()).transaction(SOURCES, 'readonly')
      const sources = await result(tx.objectStore(SOURCES).getAll() as IDBRequest<Source[]>)
      return { savedAt: record.savedAt, pages: record.pages, sources }
    },

    async write(next, put, remove) {
      const tx = (await db()).transaction([SOURCES, META], 'readwrite')
      const sources = tx.objectStore(SOURCES)
      for (const source of put) sources.put(source)
      for (const id of remove) sources.delete(id)
      const record: MetaRecord = {
        key: 'session',
        savedAt: next.savedAt,
        pageCount: next.pages.length,
        files: next.files,
        pages: next.pages,
      }
      tx.objectStore(META).put(record)
      await done(tx)
    },

    async clear() {
      const tx = (await db()).transaction([SOURCES, META], 'readwrite')
      tx.objectStore(SOURCES).clear()
      tx.objectStore(META).clear()
      await done(tx)
    },
  }
}


let shared: SessionDb | undefined

/** The one connection the app uses. Opened on first use, so it costs nothing until then. */
export const getSessionDb = () => (shared ??= openSessionDb())
