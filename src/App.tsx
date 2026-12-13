import { useState } from 'react'
import { DropOverlay } from './components/DropOverlay'
import { DropZone } from './components/DropZone'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { PageGrid } from './components/PageGrid'
import { Toolbar } from './components/Toolbar'
import { useFileDrag } from './hooks/useFileDrag'
import { useLeaveWarning } from './hooks/useLeaveWarning'
import { useShortcuts } from './hooks/useShortcuts'
import { loadFiles } from './lib/loadFiles'
import { splitPdfs } from './lib/pdfFiles'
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
    const { pdfs, skipped } = splitPdfs(files)
    const issues = skipped.map((name) => `${name}: only PDF files can be added.`)

    if (pdfs.length > 0) {
      setLoading(true)
      try {
        const { sources, pages, failures } = await loadFiles(pdfs)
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
    <>
      <Header />
      <DropOverlay show={dragging} />

      {hasPages ? (
        <main className="workspace">
          <DropZone onFiles={handleFiles} compact busy={loading} dragging={dragging} />
          <Problems items={problems} />
          <Toolbar />
          <PageGrid />
        </main>
      ) : (
        <main>
          <Hero onFiles={handleFiles} busy={loading} dragging={dragging} />
          <div className="workspace workspace--bare">
            <Problems items={problems} />
          </div>
        </main>
      )}
    </>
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
