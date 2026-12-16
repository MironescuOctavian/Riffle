import { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Backdrop } from './components/Backdrop'
import { DropOverlay } from './components/DropOverlay'
import { Features } from './components/Features'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { HowItWorks } from './components/HowItWorks'
import { PasswordDialog } from './components/PasswordDialog'
import { Problems } from './components/Problems'
import { RestoreBanner } from './components/RestoreBanner'
import { useFileDrag } from './hooks/useFileDrag'
import { useLeaveWarning } from './hooks/useLeaveWarning'
import { useShortcuts } from './hooks/useShortcuts'
import { startAutosave } from './lib/autosave'
import { sortFiles } from './lib/fileTypes'
import type { LockedFile } from './lib/loadFiles'
import { getSessionDb } from './lib/sessionDb'
import { usePages } from './store/pagesStore'
import { useSession } from './store/sessionStore'
import './App.css'

// The page grid, the viewer and the PDF libraries are separate chunks. They are
// fetched when the browser is idle, so the start page paints first and the
// chunks are normally there by the time a file is dropped.
const loadWorkspace = () => import('./components/Workspace')
const loadFilesModule = () => import('./lib/loadFiles')
const Workspace = lazy(() => loadWorkspace().then((m) => ({ default: m.Workspace })))

function prefetchWhenIdle() {
  const run = () => {
    void loadWorkspace()
    void loadFilesModule()
  }
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: 4000 })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(run, 2000)
  return () => window.clearTimeout(id)
}

export default function App() {
  const { t } = useTranslation()
  const hasPages = usePages((s) => s.pages.length > 0)
  const addLoaded = usePages((s) => s.addLoaded)
  const [problems, setProblems] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  // Protected PDFs wait here for their password, one dialog at a time.
  const [locked, setLocked] = useState<LockedFile[]>([])
  const saved = useSession((s) => s.saved)
  const autosaving = useSession((s) => s.enabled && !s.failed)
  const [restoring, setRestoring] = useState(false)
  useShortcuts()
  useEffect(prefetchWhenIdle, [])
  // With autosave working there is nothing to lose by leaving.
  useLeaveWarning(hasPages && !autosaving)

  // Look for work an earlier visit left behind, then keep saving this one.
  useEffect(() => {
    const db = getSessionDb()
    db.summary()
      .then((summary) => useSession.getState().found(summary))
      // Storage that cannot be read (private windows, for one) just means no session.
      .catch(() => useSession.getState().found(null))
    return startAutosave(db)
  }, [])

  async function restoreSaved() {
    setRestoring(true)
    try {
      const snapshot = await getSessionDb().load()
      const { restoreSession } = await loadFilesModule()
      const restored = snapshot ? await restoreSession(snapshot) : null
      if (restored && restored.pages.length > 0) addLoaded(restored.sources, restored.pages)
      else setProblems([t('restore.failed')])
    } catch {
      setProblems([t('restore.failed')])
    } finally {
      setRestoring(false)
      useSession.getState().settle()
    }
  }

  function discardSaved() {
    useSession.getState().settle()
    void getSessionDb().clear().catch(() => {})
  }

  async function handleFiles(files: File[]) {
    if (files.length === 0) return
    const { accepted, skipped } = sortFiles(files)
    const issues = skipped.map((name) => t('problems.onlyPdf', { name }))

    if (accepted.length > 0) {
      setLoading(true)
      try {
        const { loadFiles } = await loadFilesModule()
        const { sources, pages, failures, locked: needPassword } = await loadFiles(accepted)
        if (pages.length > 0) addLoaded(sources, pages)
        issues.push(...failures.map((f) => t('problems.item', { name: f.name, reason: f.reason })))
        if (needPassword.length > 0) setLocked((queue) => [...queue, ...needPassword])
      } finally {
        setLoading(false)
      }
    }
    setProblems(issues)
  }

  // Tries the password on the file at the front of the queue. False means it
  // was wrong, so the dialog stays for another go.
  async function unlockCurrent(password: string) {
    const file = locked[0]
    const { loadUnlocked } = await loadFilesModule()
    const outcome = await loadUnlocked(file, password)
    if (outcome.status === 'wrong') return false
    if (outcome.status === 'ok') addLoaded(outcome.sources, outcome.pages)
    else setProblems((list) => [...list, t('problems.item', { name: file.name, reason: t('problems.unreadablePdf') })])
    setLocked((queue) => queue.slice(1))
    return true
  }

  const dragging = useFileDrag(handleFiles)

  return (
    <div className="app">
      <Backdrop quiet={hasPages} />
      <Header />
      <DropOverlay show={dragging} />

      {saved && (
        <RestoreBanner
          saved={saved}
          hasPages={hasPages}
          busy={restoring}
          onRestore={restoreSaved}
          onDiscard={discardSaved}
        />
      )}

      {hasPages ? (
        <Suspense fallback={<main className="workspace" aria-busy="true" />}>
          <Workspace
            onFiles={handleFiles}
            busy={loading}
            dragging={dragging}
            problems={problems}
          />
        </Suspense>
      ) : (
        <main>
          <Hero onFiles={handleFiles} busy={loading} dragging={dragging} />
          <div className="workspace workspace--bare">
            <Problems items={problems} />
          </div>
          <HowItWorks />
          <Features />
        </main>
      )}

      {locked.length > 0 && (
        <PasswordDialog
          key={locked[0].id}
          name={locked[0].name}
          more={locked.length - 1}
          onUnlock={unlockCurrent}
          onSkip={() => setLocked((queue) => queue.slice(1))}
        />
      )}

      <Footer />
    </div>
  )
}
