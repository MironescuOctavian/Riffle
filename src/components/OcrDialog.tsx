import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGES, languageFor, type Language } from '../lib/ocrLanguages'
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
  const { t, i18n } = useTranslation()
  const [todo, setTodo] = useState<Todo | null>(null)
  const [languages, setLanguages] = useState<Language[]>(() => [languageFor(i18n.language)])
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
    setProgress({ done, total, step: t('ocr.loading') })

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

        setProgress({ done, total, step: t('ocr.adding') })
        const source = usePages.getState().sources[sourceId]
        const bytes = await addTextLayer(source.bytes, read)
        usePages.getState().replaceSourceBytes(sourceId, bytes)
        forgetPageText(sourceId)
        await replaceDocument(sourceId, bytes)
        if (stop.current) break
      }

      setResult(done === 0 ? t('ocr.nothing') : t('ocr.done', { count: done }))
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
      title={t('ocr.title')}
      lede={t('ocr.lede')}
    >
      <form onSubmit={run}>
        <fieldset disabled={working}>
          <legend>{t('ocr.languages')}</legend>
          <div className="choice-grid">
            {(Object.keys(LANGUAGES) as Language[]).map((code) => (
              <label className="choice" key={code}>
                <input type="checkbox" checked={languages.includes(code)} onChange={() => toggle(code)} />
                <span lang={LANGUAGES[code].tag}>{LANGUAGES[code].label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <p className="modal-status" aria-live="polite">
          {working &&
            progress &&
            (progress.step ??
              t('ocr.reading', { n: Math.min(progress.done + 1, progress.total), total: progress.total }))}
          {!working && failed && t('ocr.failed')}
          {!working && !failed && result}
          {!working && !failed && !result && todo === null && t('ocr.checking')}
          {!working &&
            !failed &&
            !result &&
            todo !== null &&
            (pending === 0
              ? t('ocr.allHaveText')
              : t('ocr.pending', { count: pending }))}
        </p>

        <div className="modal-actions">
          {working ? (
            <button type="button" className="btn" onClick={() => (stop.current = true)}>
              {t('ocr.stop')}
            </button>
          ) : (
            <button type="button" className="btn" onClick={onClose}>
              {t('common.close')}
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={working || pending === 0}>
            {t('ocr.read')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
