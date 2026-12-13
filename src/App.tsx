import { useState } from 'react'
import { DropOverlay } from './components/DropOverlay'
import { DropZone } from './components/DropZone'
import { Features } from './components/Features'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { PageGrid } from './components/PageGrid'
import { PageViewer } from './components/PageViewer'
import { Toolbar } from './components/Toolbar'
import { useFileDrag } from './hooks/useFileDrag'
import { useLeaveWarning } from './hooks/useLeaveWarning'
import { useShortcuts } from './hooks/useShortcuts'
import { loadFiles } from './lib/loadFiles'
import { sortFiles } from './lib/fileTypes'
import { usePages } from './store/pagesStore'
import './App.css'

export default function App() {
  const hasPages = usePages((s) => s.pages.length > 0)
  const addLoaded = usePages((s) => s.addLoaded)
  const [problems, setProblems] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  useShortcuts()
  useLeaveWarning(hasPages)

  async function handleFiles(files: File[]) {
    if (files.length === 0) return
    const { accepted, skipped } = sortFiles(files)
    const issues = skipped.map((name) => `${name}: only PDF and image files can be added.`)

    if (accepted.length > 0) {
      setLoading(true)
      try {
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
        <main className="workspace">
          <DropZone onFiles={handleFiles} compact busy={loading} dragging={dragging} />
          <Problems items={problems} />
          <h1 className="visually-hidden">Your pages</h1>
          <Toolbar />
          <p className="workspace-hint">
            Click a page to open it full size, where you can crop, write, draw and sign. Drag pages
            to reorder them.
          </p>
          <PageGrid />
          <PageViewer />
        </main>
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

function Problems({ items }: { items: string[] }) {
  if (items.length === 0) return null
  return (
    <ul className="problems" role="alert">
      {items.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  )
}
