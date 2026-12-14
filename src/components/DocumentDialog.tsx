import { useEffect, useRef, useState } from 'react'
import { exportPreview } from '../lib/exportClient'
import { drawPreview, readProperties } from '../lib/previewPage'
import {
  DEFAULT_OPTIONS,
  hasProperties,
  unsupportedCharacters,
  type ExportOptions,
  type NumberFormat,
  type NumberPosition,
} from '../lib/stamp'
import { useOptions } from '../store/optionsStore'
import { usePages } from '../store/pagesStore'
import { Modal } from './Modal'

const POSITIONS: { value: NumberPosition; label: string }[] = [
  { value: 'bottom-center', label: 'Bottom, centre' },
  { value: 'bottom-right', label: 'Bottom, right' },
  { value: 'bottom-left', label: 'Bottom, left' },
  { value: 'top-center', label: 'Top, centre' },
  { value: 'top-right', label: 'Top, right' },
  { value: 'top-left', label: 'Top, left' },
]

const FORMATS: { value: NumberFormat; label: string }[] = [
  { value: 'n', label: '1, 2, 3' },
  { value: 'n-of-total', label: '1 / 12' },
  { value: 'page-n-of-total', label: 'Page 1 of 12' },
]

const MAX_START = 99999

type Props = {
  open: boolean
  onClose: () => void
}

/**
 * Page numbers, a watermark and the file's properties. They apply to
 * everything that is exported until switched off.
 */
export function DocumentDialog({ open, onClose }: Props) {
  // Mounted only while open (see Toolbar), so this starts from what is set.
  const [draft, setDraft] = useState<ExportOptions>(() => useOptions.getState().options)
  const [startText, setStartText] = useState(() => String(draft.numbers.start))
  const [fromFile, setFromFile] = useState<string | null>(null)

  const { numbers, watermark, properties } = draft
  const startValid = /^\d+$/.test(startText) && Number(startText) <= MAX_START
  const badCharacters = watermark.enabled ? unsupportedCharacters(watermark.text) : []
  const valid = startValid && badCharacters.length === 0

  const patchNumbers = (patch: Partial<ExportOptions['numbers']>) =>
    setDraft((d) => ({ ...d, numbers: { ...d.numbers, ...patch } }))
  const patchWatermark = (patch: Partial<ExportOptions['watermark']>) =>
    setDraft((d) => ({ ...d, watermark: { ...d.watermark, ...patch } }))
  const patchProperties = (patch: Partial<ExportOptions['properties']>) =>
    setDraft((d) => ({ ...d, properties: { ...d.properties, ...patch } }))

  // Exporting writes a fresh file, so a file's own title and author would
  // be lost. Offer them here, from the first PDF, unless some are set.
  useEffect(() => {
    if (hasProperties(useOptions.getState().options)) return
    const { pages, sources } = usePages.getState()
    const first = pages.map((p) => sources[p.sourceId]).find((s) => s?.kind === 'pdf')
    if (!first) return

    let cancelled = false
    readProperties(first.id)
      .then((found) => {
        if (cancelled || !hasProperties({ ...DEFAULT_OPTIONS, properties: found })) return
        setDraft((d) => (hasProperties(d) ? d : { ...d, properties: found }))
        setFromFile(first.name)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  function apply(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    useOptions.getState().setOptions(draft)
    onClose()
  }

  function reset() {
    setDraft(DEFAULT_OPTIONS)
    setStartText(String(DEFAULT_OPTIONS.numbers.start))
    setFromFile(null)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Numbers, watermark, details"
      lede="These apply to everything you download, extract or split. Split files each start counting again from the first number."
    >
      <form onSubmit={apply}>
        <div className="options-layout">
          <div>
            <fieldset>
              <legend>Page numbers</legend>
              <label className="check">
                <input
                  type="checkbox"
                  checked={numbers.enabled}
                  onChange={(e) => patchNumbers({ enabled: e.target.checked })}
                />
                <span>Number the pages</span>
              </label>

              <div className="field-row">
                <label className="labelled">
                  Position
                  <select
                    className="field"
                    value={numbers.position}
                    disabled={!numbers.enabled}
                    onChange={(e) => patchNumbers({ position: e.target.value as NumberPosition })}
                  >
                    {POSITIONS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="labelled">
                  Style
                  <select
                    className="field"
                    value={numbers.format}
                    disabled={!numbers.enabled}
                    onChange={(e) => patchNumbers({ format: e.target.value as NumberFormat })}
                  >
                    {FORMATS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="labelled">
                Start at
                <input
                  type="text"
                  inputMode="numeric"
                  className="field field--number"
                  value={startText}
                  disabled={!numbers.enabled}
                  aria-invalid={numbers.enabled && !startValid}
                  onChange={(e) => {
                    setStartText(e.target.value)
                    if (/^\d+$/.test(e.target.value) && Number(e.target.value) <= MAX_START) {
                      patchNumbers({ start: Number(e.target.value) })
                    }
                  }}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={numbers.skipFirst}
                  disabled={!numbers.enabled}
                  onChange={(e) => patchNumbers({ skipFirst: e.target.checked })}
                />
                <span>Leave the first page unnumbered</span>
              </label>
            </fieldset>

            <fieldset>
              <legend>Watermark</legend>
              <label className="check">
                <input
                  type="checkbox"
                  checked={watermark.enabled}
                  onChange={(e) => patchWatermark({ enabled: e.target.checked })}
                />
                <span>Stamp text on every page</span>
              </label>
              <label className="labelled">
                Text
                <input
                  type="text"
                  className="field"
                  placeholder="CONFIDENTIAL"
                  maxLength={60}
                  value={watermark.text}
                  disabled={!watermark.enabled}
                  aria-invalid={badCharacters.length > 0}
                  onChange={(e) => patchWatermark({ text: e.target.value })}
                />
              </label>
              {badCharacters.length > 0 && (
                <p className="field-note field-note--error" role="alert">
                  The fonts cannot draw {badCharacters.join(' ')}. Latin letters, Romanian ones
                  included, work. Cyrillic, Greek and other scripts do not.
                </p>
              )}
              <label className="labelled">
                <span>
                  Strength <output>{Math.round(watermark.opacity * 100)}%</output>
                </span>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={Math.round(watermark.opacity * 100)}
                  disabled={!watermark.enabled}
                  onChange={(e) => patchWatermark({ opacity: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={watermark.diagonal}
                  disabled={!watermark.enabled}
                  onChange={(e) => patchWatermark({ diagonal: e.target.checked })}
                />
                <span>Run it diagonally</span>
              </label>
            </fieldset>

            <fieldset>
              <legend>File details</legend>
              <label className="labelled">
                Title
                <input
                  type="text"
                  className="field"
                  value={properties.title}
                  onChange={(e) => patchProperties({ title: e.target.value })}
                />
              </label>
              <div className="field-row">
                <label className="labelled">
                  Author
                  <input
                    type="text"
                    className="field"
                    value={properties.author}
                    onChange={(e) => patchProperties({ author: e.target.value })}
                  />
                </label>
                <label className="labelled">
                  Subject
                  <input
                    type="text"
                    className="field"
                    value={properties.subject}
                    onChange={(e) => patchProperties({ subject: e.target.value })}
                  />
                </label>
              </div>
              <label className="labelled">
                Keywords, separated by commas
                <input
                  type="text"
                  className="field"
                  value={properties.keywords}
                  onChange={(e) => patchProperties({ keywords: e.target.value })}
                />
              </label>
              {fromFile && <p className="field-note">Filled in from {fromFile}.</p>}
            </fieldset>
          </div>

          <Preview options={draft} valid={valid} />
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={reset}>
            Turn all off
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={!valid}>
            Apply
          </button>
        </div>
      </form>
    </Modal>
  )
}

// The first page that will carry a number, run through the real export so
// that what is shown is what is written.
function Preview({ options, valid }: { options: ExportOptions; valid: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pages = usePages((s) => s.pages)
  const sources = usePages((s) => s.sources)
  const [failed, setFailed] = useState(false)

  const index = options.numbers.enabled && options.numbers.skipFirst && pages.length > 1 ? 1 : 0

  useEffect(() => {
    const page = pages[index]
    // Keep the last good preview while the text is not valid.
    if (!page || !valid) return

    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const bytes = await exportPreview(page, index, pages.length, sources, options)
        if (cancelled || !canvas.current) return
        await drawPreview(bytes, canvas.current, 224)
        if (!cancelled) setFailed(false)
      } catch (err) {
        console.error(err)
        if (!cancelled) setFailed(true)
      }
    }, 150)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [options, valid, pages, sources, index])

  if (pages.length === 0) return null

  return (
    <figure className="options-preview">
      <canvas ref={canvas} aria-label={`Preview of page ${index + 1}`} />
      <figcaption>
        {failed ? 'Could not draw the preview' : `Page ${index + 1} of ${pages.length}`}
      </figcaption>
    </figure>
  )
}
