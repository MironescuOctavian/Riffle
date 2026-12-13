import { useState } from 'react'
import { DropZone } from './components/DropZone'
import { Header } from './components/Header'
import './App.css'

export default function App() {
  const [files, setFiles] = useState<File[]>([])

  return (
    <>
      <Header />
      <main className="workspace">
        <DropZone onFiles={(added) => setFiles((prev) => [...prev, ...added])} />
        <ul>
          {files.map((f) => (
            <li key={f.name + f.lastModified}>{f.name}</li>
          ))}
        </ul>
      </main>
    </>
  )
}
