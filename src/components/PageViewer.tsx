import { useEffect, useMemo, useRef, useState } from 'react'
import {
  NO_CROP,
  dragCrop,
  isCropped,
  rotateCrop,
  tidyCrop,
  unrotateCrop,
  type Handle,
} from '../lib/crop'
import { describePage, renderRegion } from '../lib/pageView'
import { getOpenDocument } from '../lib/pdfjs'
import { usePages } from '../store/pagesStore'
import type { Crop, PageItem } from '../store/types'
import { useViewer } from '../store/viewerStore'
import { CloseIcon, CropIcon, RotateLeftIcon, RotateRightIcon } from './icons'
import './PageViewer.css'

const HANDLES: { handle: Exclude<Handle, 'move'>; label: string }[] = [
  { handle: 'nw', label: 'top left corner' },
  { handle: 'n', label: 'top edge' },
  { handle: 'ne', label: 'top right corner' },
  { handle: 'e', label: 'right edge' },
  { handle: 'se', label: 'bottom right corner' },
  { handle: 's', label: 'bottom edge' },
  { handle: 'sw', label: 'bottom left corner' },
  { handle: 'w', label: 'left edge' },
]

const mm = (points: number) => Math.round((points * 25.4) / 72)

// The page that is open, shown on top of everything else.
export function PageViewer() {
  const pageId = useViewer((s) => s.pageId)
  const page = usePages((s) => s.pages.find((p) => p.id === pageId))
  const index = usePages((s) => s.pages.findIndex((p) => p.id === pageId))
  const total = usePages((s) => s.pages.length)

  // A page that is deleted or undone away while open closes the viewer.
  if (!page) return null
  return <ViewerDialog page={page} index={index} total={total} />
}

type Props = { page: PageItem; index: number; total: number }

function ViewerDialog({ page, index, total }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ handle: Handle; start: Crop; rect: DOMRect; x: number; y: number } | null>(null)

  const sourceName = usePages((s) => s.sources[page.sourceId]?.name)

  const [cropping, setCropping] = useState(false)
  // The crop while a handle is being dragged. It only goes into the store,
  // and so into undo, when the drag ends.
  const [live, setLive] = useState<Crop | null>(null)
  const [stageSize, setStageSize] = useState<{ w: number; h: number } | null>(null)
  const [shown, setShown] = useState<{ w: number; h: number } | null>(null)
  const [fullSize, setFullSize] = useState<{ w: number; h: number } | null>(null)
  const [failed, setFailed] = useState(false)

  // Mounted only while a page is open, so open it straight away.
  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
  }, [])

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const watcher = new ResizeObserver(([entry]) =>
      setStageSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])

  // What is drawn. While cropping the whole page is shown, with the crop
  // laid over it, so the stored crop is left out of the picture.
  const storedCrop = page.crop
  const view: PageItem = useMemo(
    () => ({
      id: page.id,
      sourceId: page.sourceId,
      pageIndex: page.pageIndex,
      rotation: page.rotation,
      crop: cropping ? undefined : storedCrop,
    }),
    [page.id, page.sourceId, page.pageIndex, page.rotation, cropping, storedCrop],
  )

  useEffect(() => {
    if (!stageSize || stageSize.w < 20 || stageSize.h < 20) return

    let cancelled = false
    let task: { cancel: () => void } | undefined

    async function draw(size: { w: number; h: number }) {
      try {
        const doc = await getOpenDocument(view.sourceId)
        const pdfPage = await doc.getPage(view.pageIndex + 1)
        if (cancelled) return

        const info = describePage(pdfPage, view)
        const fit = Math.min(size.w / info.cropWidth, size.h / info.cropHeight)
        let scale = fit * Math.min(window.devicePixelRatio || 1, 2)
        const longest = Math.max(info.cropWidth, info.cropHeight) * scale
        if (longest > 4000) scale *= 4000 / longest

        // Drawn off screen and copied over at the end, so that a page that
        // is replaced while the next one renders never flashes blank.
        const buffer = document.createElement('canvas')
        const render = renderRegion(pdfPage, view, scale, buffer)
        task = render
        await render.promise
        if (cancelled || !canvas.current) return

        canvas.current.width = buffer.width
        canvas.current.height = buffer.height
        canvas.current.getContext('2d')?.drawImage(buffer, 0, 0)
        setShown({ w: info.cropWidth * fit, h: info.cropHeight * fit })
        // The whole page, whatever is cropped.
        const whole = describePage(pdfPage, { ...view, crop: undefined })
        setFullSize({ w: whole.width, h: whole.height })
        setFailed(false)
      } catch (err) {
        if (err instanceof Error && err.name === 'RenderingCancelledException') return
        console.error(err)
        if (!cancelled) setFailed(true)
      }
    }
    void draw(stageSize)

    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [view, stageSize])

  /* ---- Cropping ---- */

  // The crop as it looks on the page on screen.
  const current: Crop = live ?? rotateCrop(page.crop ?? NO_CROP, page.rotation)

  function commit(onScreen: Crop) {
    usePages.getState().setCrop([page.id], tidyCrop(unrotateCrop(onScreen, page.rotation)))
  }

  const begin = (handle: Handle) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || !frame.current) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      handle,
      start: current,
      rect: frame.current.getBoundingClientRect(),
      x: e.clientX,
      y: e.clientY,
    }
  }

  const dragged = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return null
    return dragCrop(d.start, d.handle, (e.clientX - d.x) / d.rect.width, (e.clientY - d.y) / d.rect.height)
  }

  function move(e: React.PointerEvent) {
    const next = dragged(e)
    if (next) setLive(next)
  }

  function end(e: React.PointerEvent) {
    const next = dragged(e)
    drag.current = null
    setLive(null)
    if (next) commit(next)
  }

  const nudge = (handle: Handle) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01
    const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
    const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
    if (dx === 0 && dy === 0) return
    // Arrow keys on a handle move the handle, not the page.
    e.preventDefault()
    e.stopPropagation()
    commit(dragCrop(current, handle, dx, dy))
  }

  /* ---- Moving between pages ---- */

  function go(to: number) {
    const target = usePages.getState().pages[to]
    if (target) useViewer.getState().open(target.id)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowLeft') go(index - 1)
    else if (e.key === 'ArrowRight') go(index + 1)
  }

  const rotate = (by: 90 | -90) => usePages.getState().rotate([page.id], by)

  const kept = fullSize && {
    w: fullSize.w * (1 - current.left - current.right),
    h: fullSize.h * (1 - current.top - current.bottom),
  }

  return (
    <dialog
      ref={dialog}
      className="viewer"
      aria-label={`Page ${index + 1} of ${total}`}
      onClose={() => useViewer.getState().close()}
      onKeyDown={onKeyDown}
    >
      <header className="viewer-bar">
        <div className="viewer-nav">
          <button type="button" className="btn" disabled={index === 0} onClick={() => go(index - 1)}>
            Previous
          </button>
          <button
            type="button"
            className="btn"
            disabled={index === total - 1}
            onClick={() => go(index + 1)}
          >
            Next
          </button>
        </div>

        <p className="viewer-title" aria-live="polite">
          <strong>
            Page {index + 1} of {total}
          </strong>
          <span className="mono">
            {kept && ` · ${mm(kept.w)} × ${mm(kept.h)} mm`}
            {sourceName && ` · ${sourceName}`}
          </span>
        </p>

        <div className="viewer-tools">
          <button
            type="button"
            className="btn btn--icon"
            onClick={() => rotate(-90)}
            aria-label="Rotate left"
            title="Rotate left"
          >
            <RotateLeftIcon />
          </button>
          <button
            type="button"
            className="btn btn--icon"
            onClick={() => rotate(90)}
            aria-label="Rotate right"
            title="Rotate right"
          >
            <RotateRightIcon />
          </button>
          <button
            type="button"
            className={cropping ? 'btn btn--primary' : 'btn'}
            aria-pressed={cropping}
            onClick={() => setCropping((c) => !c)}
          >
            <CropIcon /> {cropping ? 'Done cropping' : 'Crop'}
          </button>
          <button
            type="button"
            className="btn btn--icon"
            onClick={() => dialog.current?.close()}
            aria-label="Close"
            title="Close"
          >
            <CloseIcon />
          </button>
        </div>

        {cropping && (
          <div className="viewer-croptools">
            <p className="viewer-hint">
              Drag the edges, the corners or the frame. With a handle focused, the arrow keys move
              it (Shift for bigger steps).
            </p>
            <button
              type="button"
              className="btn"
              disabled={!isCropped(page.crop)}
              onClick={() => usePages.getState().setCrop([page.id], undefined)}
            >
              Reset crop
            </button>
            <button
              type="button"
              className="btn"
              disabled={!isCropped(page.crop) || total < 2}
              onClick={() =>
                usePages
                  .getState()
                  .setCrop(
                    usePages.getState().pages.map((p) => p.id),
                    page.crop,
                  )
              }
              title="Cut the same amount off every page"
            >
              Use on all pages
            </button>
          </div>
        )}
      </header>

      <div ref={stage} className="viewer-stage">
        {failed && <p className="viewer-error">Could not draw this page.</p>}
        <div
          ref={frame}
          className="viewer-frame"
          style={shown ? { width: shown.w, height: shown.h } : { visibility: 'hidden' }}
        >
          <canvas ref={canvas} />

          {cropping && (
            <>
              <i className="crop-dim" style={{ top: 0, left: 0, right: 0, height: `${current.top * 100}%` }} />
              <i className="crop-dim" style={{ bottom: 0, left: 0, right: 0, height: `${current.bottom * 100}%` }} />
              <i
                className="crop-dim"
                style={{ top: `${current.top * 100}%`, bottom: `${current.bottom * 100}%`, left: 0, width: `${current.left * 100}%` }}
              />
              <i
                className="crop-dim"
                style={{ top: `${current.top * 100}%`, bottom: `${current.bottom * 100}%`, right: 0, width: `${current.right * 100}%` }}
              />

              <div
                className="crop-rect"
                style={{
                  left: `${current.left * 100}%`,
                  top: `${current.top * 100}%`,
                  right: `${current.right * 100}%`,
                  bottom: `${current.bottom * 100}%`,
                }}
                onPointerDown={begin('move')}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={() => {
                  drag.current = null
                  setLive(null)
                }}
              >
                {HANDLES.map(({ handle, label }) => (
                  <button
                    key={handle}
                    type="button"
                    className={`crop-handle crop-handle--${handle}`}
                    aria-label={`Crop ${label}`}
                    onPointerDown={begin(handle)}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={() => {
                      drag.current = null
                      setLive(null)
                    }}
                    onKeyDown={nudge(handle)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}
