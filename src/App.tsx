import { useState } from 'react'
import { DropZone } from './components/DropZone'
import { Header } from './components/Header'
import { PageGrid } from './components/PageGrid'
import { loadFiles } from './lib/loadFiles'
import { usePages } from './store/pagesStore'
import './App.css'

export default function App() {
  const hasPages = usePages((s) => s.pages.length > 0)
  const addLoaded = usePages((s) => s.addLoaded)
  const [problems, setProblems] = useState<string[]>([])

  async function handleFiles(files: File[]) {
    const { sources, pages, failures } = await loadFiles(files)
    addLoaded(sources, pages)
    setProblems(failures.map((f) => `${f.name}: ${f.reason}`))
  }

  return (
    <>
      <Header />
      <main className="workspace">
        <DropZone onFiles={handleFiles} compact={hasPages} />
        {problems.length > 0 && (
          <ul className="problems" role="alert">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <PageGrid />
      </main>
    </>
  )
}
