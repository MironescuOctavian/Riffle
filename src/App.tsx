import { lazy, Suspense, useEffect, useState } from 'react'
import { DropOverlay } from './components/DropOverlay'
import { Features } from './components/Features'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { Problems } from './components/Problems'
import { useFileDrag } from './hooks/useFileDrag'
import { useLeaveWarning } from './hooks/useLeaveWarning'
import { useShortcuts } from './hooks/useShortcuts'
import { sortFiles } from './lib/fileTypes'
import { usePages } from './store/pagesStore'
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
  const hasPages = usePages((s) => s.pages.length > 0)
  const addLoaded = usePages((s) => s.addLoaded)
  const [problems, setProblems] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  useShortcuts()
  useEffect(prefetchWhenIdle, [])
  useLeaveWarning(hasPages)

  async function handleFiles(files: File[]) {
    if (files.length === 0) return
    const { accepted, skipped } = sortFiles(files)
    const issues = skipped.map((name) => `${name}: only PDF and image files can be added.`)

    if (accepted.length > 0) {
      setLoading(true)
      try {
        const { loadFiles } = await loadFilesModule()
        const { sources, pages, failures } = await loadFiles(accepted)
        addLoaded(sources, pages)
        issues.push(...failures.map((f) => `${f.name}: ${f.reason}`))
      } finally {
        setLoading(false)
      }
    }
    setProblems(issues)
  }

  const dragging = useFileDrag(handleFiles)

  return (
    <div className="app">
      <Header />
      <DropOverlay show={dragging} />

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
          <Features />
        </main>
      )}

      <Footer />
    </div>
  )
}
