import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { download } from '../lib/download'
import { MIME, exportImages, imageFileNames, type Dpi, type ImageFormat } from '../lib/exportImages'
import { baseName } from '../lib/naming'
import { useOptions } from '../store/optionsStore'
import { selectedInOrder, usePages } from '../store/pagesStore'
import { Modal } from './Modal'

type Scope = 'all' | 'selected'

const FORMATS: ImageFormat[] = ['png', 'jpeg']

const RESOLUTIONS: Dpi[] = [72, 150, 300]

type Props = {
  open: boolean
  onClose: () => void
}

export function ImagesDialog({ open, onClose }: Props) {
  const { t } = useTranslation()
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
      const images = await exportImages(targets, format, dpi, (done, total) => setProgress([done, total]), {
        all: pages,
        sources,
        options: useOptions.getState().options,
      })

      if (images.length === 1) {
        download(images[0], names[0], MIME[format])
      } else {
        const { zipFiles } = await import('../lib/exportClient')
        const zip = await zipFiles(images.map((bytes, i) => ({ name: names[i], bytes })))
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
      title={t('images.title')}
      lede={t('images.lede')}
    >
      <form onSubmit={run}>
        <fieldset disabled={working}>
          <legend>{t('images.pages')}</legend>
          <label className="choice">
            <input
              type="radio"
              name="scope"
              checked={!useSelection}
              onChange={() => setScope('all')}
            />
            <span>{t('images.all', { count: pages.length })}</span>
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
              {chosen.length === 0 ? t('images.noneSelected') : t('images.selected', { count: chosen.length })}
            </span>
          </label>
        </fieldset>

        <fieldset disabled={working}>
          <legend>{t('images.format')}</legend>
          {FORMATS.map((f) => (
            <label className="choice" key={f}>
              <input
                type="radio"
                name="format"
                checked={format === f}
                onChange={() => setFormat(f)}
              />
              <span>{t(`images.${f}`)}</span>
            </label>
          ))}
        </fieldset>

        <fieldset disabled={working}>
          <legend>{t('images.resolution')}</legend>
          {RESOLUTIONS.map((r) => (
            <label className="choice" key={r}>
              <input
                type="radio"
                name="dpi"
                checked={dpi === r}
                onChange={() => setDpi(r)}
              />
              <span>{t(`images.dpi${r}`)}</span>
            </label>
          ))}
        </fieldset>

        <p className="modal-status" aria-live="polite">
          {working && progress && t('images.rendering', { n: Math.min(progress[0] + 1, progress[1]), total: progress[1] })}
          {!working && failed && t('images.failed')}
          {!working && !failed && heavy && t('images.heavy')}
          {!working &&
            !failed &&
            !heavy &&
            t('images.summary', { count: targets.length })}
        </p>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose} disabled={working}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={working || targets.length === 0}
          >
            {targets.length === 1 ? t('images.downloadImage') : t('images.downloadZip')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
