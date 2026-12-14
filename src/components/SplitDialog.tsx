import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { download } from '../lib/download'
import { exportGroups } from '../lib/exportClient'
import { baseName } from '../lib/naming'
import { planSplit, splitFileNames, type SplitMode } from '../lib/split'
import { zipFiles } from '../lib/zip'
import { useOptions } from '../store/optionsStore'
import { usePages } from '../store/pagesStore'
import { Modal } from './Modal'

type Kind = SplitMode['kind']

type Props = {
  open: boolean
  onClose: () => void
}

export function SplitDialog({ open, onClose }: Props) {
  const { t, i18n } = useTranslation()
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

  // The reasons it gives are in the page's language, so a change of language redoes it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => planSplit(pages.length, mode), [pages.length, mode, i18n.language])
  const working = progress !== null

  async function run(e: React.FormEvent) {
    e.preventDefault()
    if (!plan.ok || working) return

    const { pages, sources } = usePages.getState()
    const groups = plan.groups.map((g) => g.map((i) => pages[i]))
    const base = baseName(pages, sources)

    setFailed(false)
    setProgress([0, groups.length])
    try {
      const files = await exportGroups(
        groups,
        sources,
        (done, total) => setProgress([done, total]),
        useOptions.getState().options,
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
    <Modal
      open={open}
      onClose={onClose}
      busy={working}
      title={t('split.title')}
      lede={t('split.lede')}
    >
      <form onSubmit={run}>
        <fieldset disabled={working}>
          <legend className="visually-hidden">{t('split.how')}</legend>

          <label className="choice">
            <input
              type="radio"
              name="kind"
              checked={kind === 'each'}
              onChange={() => setKind('each')}
            />
            <span>{t('split.each')}</span>
          </label>

          <label className="choice">
            <input
              type="radio"
              name="kind"
              checked={kind === 'every'}
              onChange={() => setKind('every')}
            />
            <span>
              {t('split.everyBefore')}{' '}
              <input
                type="number"
                min={1}
                inputMode="numeric"
                className="field field--number"
                value={size}
                disabled={kind !== 'every'}
                aria-label={t('split.perFile')}
                aria-invalid={sizeProblem}
                onChange={(e) => setSize(e.target.value)}
              />{' '}
              {t('split.everyAfter')}
            </span>
          </label>

          <label className="choice">
            <input
              type="radio"
              name="kind"
              checked={kind === 'ranges'}
              onChange={() => setKind('ranges')}
            />
            <span>{t('split.ranges')}</span>
          </label>
          <input
            type="text"
            className="field field--indented"
            placeholder={t('split.rangesPlaceholder')}
            value={ranges}
            disabled={kind !== 'ranges'}
            aria-label={t('split.rangesLabel')}
            aria-invalid={rangeProblem}
            onChange={(e) => setRanges(e.target.value)}
          />
        </fieldset>

        <p className="modal-status" aria-live="polite">
          {working &&
            progress &&
            t('split.building', { n: Math.min(progress[0] + 1, progress[1]), total: progress[1] })}
          {!working && failed && t('split.failed')}
          {!working &&
            !failed &&
            plan.ok &&
            t('split.summary', { files: plan.groups.length, pages: pages.length })}
          {!working && !failed && !plan.ok && (rangeProblem || sizeProblem) && plan.error}
        </p>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose} disabled={working}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn--primary" disabled={!plan.ok || working}>
            {plan.ok && plan.groups.length === 1 ? t('split.downloadPdf') : t('split.downloadZip')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
