import { usePages } from '../store/pagesStore'
import { useSession } from '../store/sessionStore'
import type { PageItem, Source } from '../store/types'
import type { SessionDb } from './sessionDb'

/**
 * What would be kept for the pages as they are: the pages, and the files
 * they use. A file the person unlocked with a password is left out, since
 * saving it would put an unprotected copy of it on the disk.
 */
export function snapshotOf(pages: PageItem[], sources: Record<string, Source>) {
  const kept = pages.filter((p) => sources[p.sourceId] && !sources[p.sourceId].decrypted)
  const used = [...new Set(kept.map((p) => p.sourceId))]
  return { pages: kept, sources: used.map((id) => sources[id]) }
}

/**
 * Keeps the work in the browser's storage, a moment after every change. Each
 * file is written once, however many edits follow, and dropped when no page
 * uses it any more. Returns a function that stops it.
 */
export function startAutosave(db: SessionDb, delay = 1000) {
  // The files already in storage, by the bytes that were written, so a file
  // that changed is written again.
  const stored = new Map<string, Uint8Array>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let chain: Promise<void> = Promise.resolve()
  // Set once what was kept has been deleted because autosave is off.
  let wiped = false

  // The first save after the page opens has to know what is already there.
  async function save() {
    const { enabled, status } = useSession.getState()
    if (status !== 'ready') return

    // Turning autosave off also removes what it had kept.
    if (!enabled) {
      if (wiped) return
      try {
        await db.clear()
        stored.clear()
        wiped = true
      } catch (err) {
        console.warn('Could not remove the saved session', err)
      }
      return
    }
    wiped = false

    const { pages, sources } = usePages.getState()
    const snapshot = snapshotOf(pages, sources)

    try {
      if (snapshot.pages.length === 0) {
        if (stored.size > 0 || (await db.summary())) await db.clear()
        stored.clear()
      } else {
        const ids = new Set(snapshot.sources.map((s) => s.id))
        const put = snapshot.sources.filter((s) => stored.get(s.id) !== s.bytes)
        const remove = [...stored.keys()].filter((id) => !ids.has(id))
        await db.write({ savedAt: Date.now(), pages: snapshot.pages, files: ids.size }, put, remove)
        for (const s of put) stored.set(s.id, s.bytes)
        for (const id of remove) stored.delete(id)
      }
      useSession.getState().setFailed(false)
    } catch (err) {
      console.warn('Could not save the session', err)
      useSession.getState().setFailed(true)
    }
  }

  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    chain = chain.then(save)
    return chain
  }

  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }

  // Edits, the person deciding about an old session, and turning it on or off.
  const stopPages = usePages.subscribe((state, before) => {
    if (state.pages !== before.pages || state.sources !== before.sources) schedule()
  })
  const stopSession = useSession.subscribe((state, before) => {
    if (state.status !== before.status || state.enabled !== before.enabled) schedule()
  })

  // A closing tab will not wait for the timer.
  const onHide = () => {
    if (document.visibilityState === 'hidden' && timer !== undefined) void flush()
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onHide)

  return () => {
    clearTimeout(timer)
    stopPages()
    stopSession()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onHide)
  }
}
