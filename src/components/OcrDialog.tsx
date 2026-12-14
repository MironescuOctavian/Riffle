import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, type Language } from '../lib/ocrLanguages'
import { forgetPageText, getPageText } from '../lib/pageText'
import { replaceDocument } from '../lib/pdfjs'
import { usePages } from '../store/pagesStore'
import { Modal } from './Modal'

type Props = {
  open: boolean
  onClose: () => void
}

// The pages of each file that have no text of their own, so are scans.
type Todo = Map<string, number[]>

const count = (todo: Todo) => [...todo.values()].reduce((sum, list) => sum + list.length, 0)

export function OcrDialog({ open, onClose }: Props) {
  const [todo, setTodo] = useState<Todo | null>(null)
  const [languages, setLanguages] = useState<Language[]>(['eng'])
  const [progress, setProgress] = useState<{ done: number; total: number; step?: string } | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const stop = useRef(false)
  const working = progress !== null

  // Find the pages that need it: those where no text can be read.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { pages, sources } = usePages.getState()
      const seen = new Set<string>()
      const found: Todo = new Map()
      for (const page of pages) {
        const key = `${page.sourceId}:${page.pageIndex}`
        if (seen.has(key) || !sources[page.sourceId]) continue
        seen.add(key)
        const { text } = await getPageText(page.sourceId, page.pageIndex)
        if (text.trim() === '') found.set(page.sourceId, [...(found.get(page.sourceId) ?? []), page.pageIndex])
      }
      if (!cancelled) setTodo(found)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const toggle = (code: Language) =>
    setLanguages((now) =>
      now.includes(code) ? (now.length > 1 ? now.filter((c) => c !== code) : now) : [...now, code],
    )

  async function run(e: React.FormEvent) {
    e.preventDefault()
    if (!todo || working || count(todo) === 0) return

    const total = count(todo)
    let done = 0
    stop.current = false
    setFailed(false)
    setResult(null)
    setProgress({ done, total, step: 'Loading the reader…' })

    let engine: Awaited<ReturnType<typeof import('../lib/ocr').startEngine>> | undefined
    try {
      const ocr = await import('../lib/ocr')
      const { addTextLayer } = await import('../lib/ocrLayer')
      engine = await ocr.startEngine(languages)

      for (const [sourceId, indexes] of todo) {
        const read = []
        for (const index of indexes) {
          if (stop.current) break
          setProgress({ done, total })
          read.push(await ocr.readPage(engine, sourceId, index))
          done++
        }
        if (read.length === 0) break

        setProgress({ done, total, step: 'Adding the text to the file…' })
        const source = usePages.getState().sources[sourceId]
        const bytes = await addTextLayer(source.bytes, read)
        usePages.getState().replaceSourceBytes(sourceId, bytes)
        forgetPageText(sourceId)
        await replaceDocument(sourceId, bytes)
        if (stop.current) break
      }

      setResult(
        done === 0
          ? 'Nothing was changed.'
          : `${done} ${done === 1 ? 'page is' : 'pages are'} now searchable.`,
      )
      setTodo(new Map())
    } catch (err) {
      console.error(err)
      setFailed(true)
    } finally {
      void engine?.stop()
      setProgress(null)
    }
  }

  const pending = todo ? count(todo) : 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={working}
      title="Make scans searchable"
      lede="Pages that are only a picture of text get an invisible text layer, so Find works on them and the text can be copied. The pages look the same. It all happens on this device."
    >
      <form onSubmit={run}>
        <fieldset disabled={working}>
          <legend className="visually-hidden">Languages</legend>
          {(Object.keys(LANGUAGES) as Language[]).map((code) => (
            <label className="choice" key={code}>
              <input type="checkbox" checked={languages.includes(code)} onChange={() => toggle(code)} />
              <span>{LANGUAGES[code].label}</span>
            </label>
          ))}
        </fieldset>

        <p className="modal-status" aria-live="polite">
          {working && progress && (progress.step ?? `Reading page ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`)}
          {!working && failed && 'Could not read the pages. The first use needs about 10 MB of memory to start.'}
          {!working && !failed && result}
          {!working && !failed && !result && todo === null && 'Checking which pages have text…'}
          {!working &&
            !failed &&
            !result &&
            todo !== null &&
            (pending === 0
              ? 'Every page already has text.'
              : `${pending} ${pending === 1 ? 'page has' : 'pages have'} no text. Reading takes a few seconds per page.`)}
        </p>

        <div className="modal-actions">
          {working ? (
            <button type="button" className="btn" onClick={() => (stop.current = true)}>
              Stop
            </button>
          ) : (
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={working || pending === 0}>
            Read pages
          </button>
        </div>
      </form>
    </Modal>
  )
}
