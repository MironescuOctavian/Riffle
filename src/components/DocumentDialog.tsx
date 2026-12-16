import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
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

// Named in the language files, under document.positions and document.formats.
const POSITIONS: NumberPosition[] = [
  'bottom-center',
  'bottom-right',
  'bottom-left',
  'top-center',
  'top-right',
  'top-left',
]

const FORMATS: NumberFormat[] = ['n', 'n-of-total', 'page-n-of-total']

const LEVELS: ExportOptions['compress'][] = ['off', 'balanced', 'small']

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
  const { t } = useTranslation()
  // Mounted only while open (see Toolbar), so this starts from what is set.
  const [draft, setDraft] = useState<ExportOptions>(() => useOptions.getState().options)
  const [startText, setStartText] = useState(() => String(draft.numbers.start))
  const [fromFile, setFromFile] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const { numbers, watermark, properties, password, compress, removeCropped } = draft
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
      title={t('document.title')}
      lede={t('document.lede')}
    >
      <form onSubmit={apply}>
        <div className="options-layout">
          <div>
            <fieldset>
              <legend>{t('document.numbers')}</legend>
              <label className="check">
                <input
                  type="checkbox"
                  checked={numbers.enabled}
                  onChange={(e) => patchNumbers({ enabled: e.target.checked })}
                />
                <span>{t('document.numberPages')}</span>
              </label>

              <div className="field-row">
                <label className="labelled">
                  {t('document.position')}
                  <select
                    className="field"
                    value={numbers.position}
                    disabled={!numbers.enabled}
                    onChange={(e) => patchNumbers({ position: e.target.value as NumberPosition })}
                  >
                    {POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        {t(`document.positions.${p}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="labelled">
                  {t('document.style')}
                  <select
                    className="field"
                    value={numbers.format}
                    disabled={!numbers.enabled}
                    onChange={(e) => patchNumbers({ format: e.target.value as NumberFormat })}
                  >
                    {FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {t(`document.formats.${f}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="labelled">
                {t('document.startAt')}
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
                <span>{t('document.skipFirst')}</span>
              </label>
            </fieldset>

            <fieldset>
              <legend>{t('document.watermark')}</legend>
              <label className="check">
                <input
                  type="checkbox"
                  checked={watermark.enabled}
                  onChange={(e) => patchWatermark({ enabled: e.target.checked })}
                />
                <span>{t('document.stamp')}</span>
              </label>
              <label className="labelled">
                {t('document.text')}
                <input
                  type="text"
                  className="field"
                  placeholder={t('document.watermarkPlaceholder')}
                  maxLength={60}
                  value={watermark.text}
                  disabled={!watermark.enabled}
                  aria-invalid={badCharacters.length > 0}
                  onChange={(e) => patchWatermark({ text: e.target.value })}
                />
              </label>
              {badCharacters.length > 0 && (
                <p className="field-note field-note--error" role="alert">
                  {t('document.badCharacters', { characters: badCharacters.join(' ') })}
                </p>
              )}
              <label className="labelled">
                <span>
                  {t('document.strength')} <output>{Math.round(watermark.opacity * 100)}%</output>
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
                <span>{t('document.diagonal')}</span>
              </label>
            </fieldset>

            <fieldset>
              <legend>{t('document.size')}</legend>
              {LEVELS.map((level) => (
                <label className="choice" key={level}>
                  <input
                    type="radio"
                    name="compress"
                    checked={compress === level}
                    onChange={() => setDraft((d) => ({ ...d, compress: level }))}
                  />
                  <span>{t(`document.levels.${level}`)}</span>
                </label>
              ))}
              <p className="field-note">{t('document.sizeNote')}</p>
            </fieldset>

            <fieldset>
              <legend>{t('document.cropped')}</legend>
              <label className="check">
                <input
                  type="checkbox"
                  checked={removeCropped}
                  onChange={(e) => setDraft((d) => ({ ...d, removeCropped: e.target.checked }))}
                />
                <span>{t('document.removeCropped')}</span>
              </label>
              <p className="field-note">{t('document.removeCroppedNote')}</p>
            </fieldset>

            <fieldset>
              <legend>{t('document.protect')}</legend>
              <label className="labelled">
                {t('document.password')}
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="field"
                  autoComplete="new-password"
                  spellCheck={false}
                  value={password}
                  onChange={(e) => setDraft((d) => ({ ...d, password: e.target.value }))}
                />
              </label>
              <label className="check">
                <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
                <span>{t('document.showPassword')}</span>
              </label>
              <p className="field-note">{t('document.passwordNote')}</p>
            </fieldset>

            <fieldset>
              <legend>{t('document.details')}</legend>
              <label className="labelled">
                {t('document.titleField')}
                <input
                  type="text"
                  className="field"
                  value={properties.title}
                  onChange={(e) => patchProperties({ title: e.target.value })}
                />
              </label>
              <div className="field-row">
                <label className="labelled">
                  {t('document.author')}
                  <input
                    type="text"
                    className="field"
                    value={properties.author}
                    onChange={(e) => patchProperties({ author: e.target.value })}
                  />
                </label>
                <label className="labelled">
                  {t('document.subject')}
                  <input
                    type="text"
                    className="field"
                    value={properties.subject}
                    onChange={(e) => patchProperties({ subject: e.target.value })}
                  />
                </label>
              </div>
              <label className="labelled">
                {t('document.keywords')}
                <input
                  type="text"
                  className="field"
                  value={properties.keywords}
                  onChange={(e) => patchProperties({ keywords: e.target.value })}
                />
              </label>
              {fromFile && <p className="field-note">{t('document.filledFrom', { name: fromFile })}</p>}
            </fieldset>
          </div>

          <Preview options={draft} valid={valid} />
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={reset}>
            {t('document.allOff')}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn--primary" disabled={!valid}>
            {t('common.apply')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// The first page that will carry a number, run through the real export so
// that what is shown is what is written.
function Preview({ options, valid }: { options: ExportOptions; valid: boolean }) {
  const { t } = useTranslation()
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
      <canvas ref={canvas} aria-label={t('document.previewOf', { n: index + 1 })} />
      <figcaption>
        {failed ? t('document.previewFailed') : t('document.previewCaption', { n: index + 1, total: pages.length })}
      </figcaption>
    </figure>
  )
}
