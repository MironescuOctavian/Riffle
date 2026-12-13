import { useMemo, useState } from 'react'
import { download } from '../lib/download'
import { MIME, exportImages, imageFileNames, type Dpi, type ImageFormat } from '../lib/exportImages'
import { baseName } from '../lib/naming'
import { zipFiles } from '../lib/zip'
import { selectedInOrder, usePages } from '../store/pagesStore'
import { Modal } from './Modal'

type Scope = 'all' | 'selected'

const FORMATS: { value: ImageFormat; label: string }[] = [
  { value: 'png', label: 'PNG: sharp, larger files' },
  { value: 'jpeg', label: 'JPG: smaller files' },
]

const RESOLUTIONS: { value: Dpi; label: string }[] = [
  { value: 72, label: 'Screen, 72 dpi' },
  { value: 150, label: 'Standard, 150 dpi' },
  { value: 300, label: 'Print, 300 dpi' },
]

type Props = {
  open: boolean
  onClose: () => void
}

export function ImagesDialog({ open, onClose }: Props) {
  const pages = usePages((s) => s.pages)
  const selected = usePages((s) => s.selected)
  const chosen = useMemo(() => selectedInOrder(pages, selected), [pages, selected])

  // This dialog is only mounted while it is open (see Toolbar), so its
  // state starts fresh each time: from the selection if there is one,
  // otherwise from everything.
  const [scope, setScope] = useState<Scope>(() =>
    usePages.getState().selected.length > 0 ? 'selected' : 'all',
  )
  const [format, setFormat] = useState<ImageFormat>('png')
  const [dpi, setDpi] = useState<Dpi>(150)
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const [failed, setFailed] = useState(false)

  const working = progress !== null
  const useSelection = scope === 'selected' && chosen.length > 0
  const targets = useSelection ? chosen : pages
  const heavy = dpi === 300 && targets.length > 40

  async function run(e: React.FormEvent) {
    e.preventDefault()
    if (working || targets.length === 0) return

    const { pages, sources } = usePages.getState()
    const position = new Map(pages.map((p, i) => [p.id, i + 1]))
    const base = baseName(targets, sources)
    const names = imageFileNames(
      base,
      targets.map((p) => position.get(p.id)!),
      pages.length,
      format,
    )

    setFailed(false)
    setProgress([0, targets.length])
    try {
      const images = await exportImages(targets, format, dpi, (done, total) =>
        setProgress([done, total]),
      )

      if (images.length === 1) {
        download(images[0], names[0], MIME[format])
      } else {
        const zip = zipFiles(images.map((bytes, i) => ({ name: names[i], bytes })))
        download(zip, `${base}-images.zip`, 'application/zip')
      }
      onClose()
    } catch (err) {
      console.error(err)
      setFailed(true)
    } finally {
      setProgress(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={working}
      title="Export as images"
      lede="Each page becomes one image, in the order shown in the grid. Several images come back in one ZIP."
    >
      <form onSubmit={run}>
        <fieldset disabled={working}>
          <legend>Pages</legend>
          <label className="choice">
            <input
              type="radio"
              name="scope"
              checked={!useSelection}
              onChange={() => setScope('all')}
            />
            <span>All {pages.length} pages</span>
          </label>
          <label className="choice">
            <input
              type="radio"
              name="scope"
              checked={useSelection}
              disabled={chosen.length === 0}
              onChange={() => setScope('selected')}
            />
            <span>
              {chosen.length === 0 ? 'Selected pages (none selected)' : `${chosen.length} selected`}
            </span>
          </label>
        </fieldset>

        <fieldset disabled={working}>
          <legend>Format</legend>
          {FORMATS.map((f) => (
            <label className="choice" key={f.value}>
              <input
                type="radio"
                name="format"
                checked={format === f.value}
                onChange={() => setFormat(f.value)}
              />
              <span>{f.label}</span>
            </label>
          ))}
        </fieldset>

        <fieldset disabled={working}>
          <legend>Resolution</legend>
          {RESOLUTIONS.map((r) => (
            <label className="choice" key={r.value}>
              <input
                type="radio"
                name="dpi"
                checked={dpi === r.value}
                onChange={() => setDpi(r.value)}
              />
              <span>{r.label}</span>
            </label>
          ))}
        </fieldset>

        <p className="modal-status" aria-live="polite">
          {working && progress && `Rendering image ${Math.min(progress[0] + 1, progress[1])} of ${progress[1]}…`}
          {!working && failed && 'Could not render the images. One of the PDFs may be damaged.'}
          {!working && !failed && heavy && 'Print quality for this many pages is slow and uses a lot of memory.'}
          {!working &&
            !failed &&
            !heavy &&
            `${targets.length} ${targets.length === 1 ? 'image' : 'images'}`}
        </p>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose} disabled={working}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={working || targets.length === 0}
          >
            {targets.length === 1 ? 'Download image' : 'Download ZIP'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
