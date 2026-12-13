import { useEffect, useMemo, useRef, useState } from 'react'
import { download } from '../lib/download'
import { exportGroups } from '../lib/exportPdf'
import { baseName } from '../lib/naming'
import { planSplit, splitFileNames, type SplitMode } from '../lib/split'
import { zipFiles } from '../lib/zip'
import { usePages } from '../store/pagesStore'
import './SplitDialog.css'

type Kind = SplitMode['kind']

type Props = {
  open: boolean
  onClose: () => void
}

export function SplitDialog({ open, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pages = usePages((s) => s.pages)

  const [kind, setKind] = useState<Kind>('each')
  const [size, setSize] = useState('2')
  const [ranges, setRanges] = useState('')
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const [failed, setFailed] = useState(false)

  const mode: SplitMode = useMemo(() => {
    if (kind === 'every') return { kind, size: Number(size) }
    if (kind === 'ranges') return { kind, text: ranges }
    return { kind }
  }, [kind, size, ranges])

  const plan = useMemo(() => planSplit(pages.length, mode), [pages.length, mode])
  const working = progress !== null

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  async function run(e: React.FormEvent) {
    e.preventDefault()
    if (!plan.ok || working) return

    const { pages, sources } = usePages.getState()
    const groups = plan.groups.map((g) => g.map((i) => pages[i]))
    const base = baseName(pages, sources)

    setFailed(false)
    setProgress([0, groups.length])
    try {
      const files = await exportGroups(groups, sources, (done, total) =>
        setProgress([done, total]),
      )

      if (files.length === 1) {
        download(files[0] as Uint8Array<ArrayBuffer>, `${base}-split.pdf`)
      } else {
        const names = splitFileNames(base, plan.groups)
        const zip = zipFiles(files.map((bytes, i) => ({ name: names[i], bytes })))
        download(zip, `${base}-split.zip`, 'application/zip')
      }
      onClose()
    } catch (err) {
      console.error(err)
      setFailed(true)
    } finally {
      setProgress(null)
    }
  }

  const rangeProblem = kind === 'ranges' && ranges.trim() !== '' && !plan.ok
  const sizeProblem = kind === 'every' && !plan.ok

  return (
    <dialog
      ref={dialog}
      className="split"
      aria-labelledby="split-title"
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === dialog.current && !working) onClose()
      }}
    >
      <form onSubmit={run}>
        <h2 id="split-title">Split into files</h2>
        <p className="split-lede">
          The pages are split in the order shown in the grid, and the files come
          back in one ZIP.
        </p>

        <fieldset disabled={working}>
          <legend className="visually-hidden">How to split</legend>

          <label className="split-option">
            <input
              type="radio"
              name="kind"
              checked={kind === 'each'}
              onChange={() => setKind('each')}
            />
            <span>One file per page</span>
          </label>

          <label className="split-option">
            <input
              type="radio"
              name="kind"
              checked={kind === 'every'}
              onChange={() => setKind('every')}
            />
            <span>
              A new file every{' '}
              <input
                type="number"
                min={1}
                inputMode="numeric"
                className="split-number"
                value={size}
                disabled={kind !== 'every'}
                aria-label="Pages per file"
                aria-invalid={sizeProblem}
                onChange={(e) => setSize(e.target.value)}
              />{' '}
              pages
            </span>
          </label>

          <label className="split-option">
            <input
              type="radio"
              name="kind"
              checked={kind === 'ranges'}
              onChange={() => setKind('ranges')}
            />
            <span>Custom ranges</span>
          </label>
          <input
            type="text"
            className="split-ranges"
            placeholder="1-3, 5, 7-9"
            value={ranges}
            disabled={kind !== 'ranges'}
            aria-label="Page ranges, separated by commas"
            aria-invalid={rangeProblem}
            onChange={(e) => setRanges(e.target.value)}
          />
        </fieldset>

        <p className="split-status" aria-live="polite">
          {working && progress && `Building file ${Math.min(progress[0] + 1, progress[1])} of ${progress[1]}…`}
          {!working && failed && 'Could not build the files. One of the PDFs may be damaged.'}
          {!working && !failed && plan.ok && `${plan.groups.length} ${plan.groups.length === 1 ? 'file' : 'files'} from ${pages.length} pages`}
          {!working && !failed && !plan.ok && (rangeProblem || sizeProblem) && plan.error}
        </p>

        <div className="split-actions">
          <button type="button" className="btn" onClick={onClose} disabled={working}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={!plan.ok || working}>
            {plan.ok && plan.groups.length === 1 ? 'Download PDF' : 'Download ZIP'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
