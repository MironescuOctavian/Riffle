import { useEffect, useMemo, useRef, useState } from 'react'
import { NO_CROP, isCropped, rotateCrop, tidyCrop, unrotateCrop } from '../lib/crop'
import {
  COLORS,
  LINE_HEIGHT,
  PEN_WIDTHS,
  SIGN_WIDTHS,
  TEXT_SIZES,
  markAt,
  markBounds,
  moveMark,
  rotatePoint,
  thinStroke,
  unrotatePoint,
  type Point,
} from '../lib/marks'
import { unsupportedInMarks } from '../lib/marksPdf'
import {
  describePage,
  measureLine,
  paintMarks,
  placementFor,
  renderRegion,
  type Placement,
} from '../lib/pageView'
import { getOpenDocument } from '../lib/pdfjs'
import { getPageText, matchRects, type Rect } from '../lib/pageText'
import type { Range } from '../lib/search'
import { loadSignature, placeSignature, saveSignature, type Signature } from '../lib/signature'
import { usePages } from '../store/pagesStore'
import type { Crop, DrawMark, Mark, PageItem, TextMark } from '../store/types'
import { pageKey, useMatches, useSearch } from '../store/searchStore'
import { useViewer } from '../store/viewerStore'
import { CropOverlay } from './CropOverlay'
import { CloseIcon, RotateLeftIcon, RotateRightIcon } from './icons'
import { SignatureDialog } from './SignatureDialog'
import { TextEditor } from './TextEditor'
import './PageViewer.css'

type Mode = 'select' | 'text' | 'draw' | 'sign' | 'crop'

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'select', label: 'Select' },
  { mode: 'text', label: 'Text' },
  { mode: 'draw', label: 'Draw' },
  { mode: 'sign', label: 'Sign' },
  { mode: 'crop', label: 'Crop' },
]

const HINTS: Record<Mode, string> = {
  select: 'Click a mark to select it and drag to move it. Double-click text to edit it.',
  text: 'Click on the page and type. Enter finishes, Shift+Enter starts a new line, Esc cancels.',
  draw: 'Draw on the page with the mouse, a pen or a finger.',
  sign: 'Click the page where the signature should go. You can move and resize it afterwards.',
  crop: 'Drag the edges, the corners or the frame. With a handle focused, the arrow keys move it (Shift for bigger steps).',
}

const EMPTY: Mark[] = []
const NO_RECTS: Rect[] = []

const mm = (points: number) => Math.round((points * 25.4) / 72)

// Where the drawn page sits, kept so that pointer positions on screen can be
// turned back into positions on the page and the other way round.
type Layout = {
  place: Placement
  // The part of the displayed page that is on screen, as fractions of it.
  region: { left: number; top: number; width: number; height: number }
  // Screen pixels per point.
  fit: number
  // The page as stored, before our rotation, in points.
  page: { width: number; height: number }
}

type Edit = {
  pageId: string
  // The mark being edited, or null for a new one.
  markId: string | null
  x: number
  y: number
  text: string
  size: number
  color: string
}

// A size being changed with the slider. `width` is in points for a drawing
// and a fraction of the page for a signature.
type Adjust = { id: string; patch: { size?: number; width?: number } }

type Gesture =
  | { kind: 'draw' }
  | { kind: 'move'; id: string; from: Point }

function withPatch(mark: Mark, patch: Adjust['patch']): Mark {
  if (mark.kind === 'text') return patch.size === undefined ? mark : { ...mark, size: patch.size }
  return patch.width === undefined ? mark : { ...mark, width: patch.width }
}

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
  // The page as drawn by pdf.js, without marks. They are painted over it
  // each time they change, which is much cheaper than rendering the page.
  const base = useRef<HTMLCanvasElement | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const strokeRef = useRef<Point[]>([])
  const adjustRef = useRef<Adjust | null>(null)

  const sourceName = usePages((s) => s.sources[page.sourceId]?.name)

  const [mode, setMode] = useState<Mode>('select')
  const cropping = mode === 'crop'

  const [stageSize, setStageSize] = useState<{ w: number; h: number } | null>(null)
  const [shown, setShown] = useState<{ w: number; h: number } | null>(null)
  const [fullSize, setFullSize] = useState<{ w: number; h: number } | null>(null)
  const [layout, setLayout] = useState<Layout | null>(null)
  const [failed, setFailed] = useState(false)

  // The crop while a handle is being dragged. It only goes into the store,
  // and so into undo, when the drag ends.
  const [live, setLive] = useState<Crop | null>(null)

  // Marks. What is in progress (a stroke being drawn, a mark being dragged,
  // a size being adjusted) is kept here and only goes into the store when
  // the gesture ends, so each one is a single undo step.
  const [color, setColor] = useState(COLORS[0])
  const [textSize, setTextSize] = useState<number>(TEXT_SIZES.default)
  const [penWidth, setPenWidth] = useState<number>(PEN_WIDTHS.default)
  const [signWidth, setSignWidth] = useState<number>(SIGN_WIDTHS.default)
  const [signature, setSignature] = useState<Signature | null>(loadSignature)
  const [padOpen, setPadOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [stroke, setStroke] = useState<Point[] | null>(null)
  const [moving, setMoving] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const [adjust, setAdjust] = useState<Adjust | null>(null)
  const [edit, setEdit] = useState<Edit | null>(null)

  const marks = page.marks ?? EMPTY

  // Where the search matches are on this page, once its text has been read.
  const ranges = useMatches(page)
  const [found, setFound] = useState<{ ranges: Range[]; rects: Rect[] } | null>(null)
  const hits = found && found.ranges === ranges ? found.rects : NO_RECTS
  const activeEdit = edit && edit.pageId === page.id ? edit : null
  const editingId = activeEdit?.markId ?? null
  const selected = mode === 'select' ? marks.find((m) => m.id === selectedId) : undefined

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

  useEffect(() => {
    if (!ranges) return
    let cancelled = false
    getPageText(page.sourceId, page.pageIndex).then(
      (text) => !cancelled && setFound({ ranges, rects: matchRects(text, ranges, (piece) => measureLine(piece, 10)) }),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [ranges, page.sourceId, page.pageIndex])

  /* ---- Drawing the page ---- */

  // While cropping the whole page is shown, with the crop laid over it, so
  // the stored crop is left out of the picture.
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

        const buffer = document.createElement('canvas')
        const render = renderRegion(pdfPage, view, scale, buffer, { marks: false })
        task = render
        await render.promise
        if (cancelled) return

        const sideways = view.rotation % 180 !== 0
        base.current = buffer
        setLayout({
          place: placementFor(info, view, scale),
          region: {
            left: info.inset.left,
            top: info.inset.top,
            width: 1 - info.inset.left - info.inset.right,
            height: 1 - info.inset.top - info.inset.bottom,
          },
          fit,
          page: sideways
            ? { width: info.height, height: info.width }
            : { width: info.width, height: info.height },
        })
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

  // The marks as they are right now, including what is half done.
  const visible = useMemo(() => {
    let list = editingId ? marks.filter((m) => m.id !== editingId) : marks
    if (adjust) list = list.map((m) => (m.id === adjust.id ? withPatch(m, adjust.patch) : m))
    if (moving) list = list.map((m) => (m.id === moving.id ? moveMark(m, moving.dx, moving.dy) : m))
    if (stroke) {
      const drawing: DrawMark = { id: 'drawing', kind: 'draw', points: stroke, width: penWidth, color }
      list = [...list, drawing]
    }
    return list
  }, [marks, editingId, adjust, moving, stroke, penWidth, color])

  useEffect(() => {
    const target = canvas.current
    const source = base.current
    if (!target || !source || !layout) return
    if (target.width !== source.width) target.width = source.width
    if (target.height !== source.height) target.height = source.height
    const ctx = target.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, target.width, target.height)
    ctx.drawImage(source, 0, 0)
    paintMarks(ctx, visible, layout.place)
  }, [layout, visible])

  /* ---- Positions ---- */

  // A point on the screen as a fraction of the stored page.
  function toStored(e: { clientX: number; clientY: number }): Point | null {
    const el = frame.current
    if (!el || !layout) return null
    const r = el.getBoundingClientRect()
    const shownPoint: Point = [
      layout.region.left + ((e.clientX - r.left) / r.width) * layout.region.width,
      layout.region.top + ((e.clientY - r.top) / r.height) * layout.region.height,
    ]
    return unrotatePoint(shownPoint, layout.place.rotation)
  }

  // A point on the stored page as percentages of the frame.
  function toFrame(p: Point): { left: number; top: number } {
    if (!layout) return { left: 0, top: 0 }
    const [x, y] = rotatePoint(p, layout.place.rotation)
    return {
      left: ((x - layout.region.left) / layout.region.width) * 100,
      top: ((y - layout.region.top) / layout.region.height) * 100,
    }
  }

  /* ---- Marks ---- */

  const put = (next: Mark[]) => usePages.getState().setMarks(page.id, next)

  const lastCharacters = (text: string) =>
    unsupportedInMarks([{ id: '', kind: 'text', x: 0, y: 0, text, size: 1, color: '' }])
  const badCharacters = activeEdit ? lastCharacters(activeEdit.text) : []

  // Finishes the text being typed. Returns false if it has to stay open
  // because of characters the PDF font cannot draw.
  function commitEdit(): boolean {
    if (!activeEdit) return true
    const text = activeEdit.text.replace(/\s+$/, '')
    if (lastCharacters(text).length > 0) return false

    setEdit(null)
    if (activeEdit.markId) {
      const id = activeEdit.markId
      put(
        text === ''
          ? marks.filter((m) => m.id !== id)
          : marks.map((m) =>
              m.id === id && m.kind === 'text'
                ? { ...m, text, size: activeEdit.size, color: activeEdit.color }
                : m,
            ),
      )
    } else if (text.trim() !== '') {
      const mark: TextMark = {
        id: crypto.randomUUID(),
        kind: 'text',
        x: activeEdit.x,
        y: activeEdit.y,
        text,
        size: activeEdit.size,
        color: activeEdit.color,
      }
      put([...marks, mark])
      setSelectedId(mark.id)
    }
    return true
  }

  function startEdit(mark: TextMark) {
    setSelectedId(mark.id)
    setEdit({
      pageId: page.id,
      markId: mark.id,
      x: mark.x,
      y: mark.y,
      text: mark.text,
      size: mark.size,
      color: mark.color,
    })
  }

  function onFrameDown(e: React.PointerEvent) {
    if (cropping || e.button !== 0 || !layout) return
    const p = toStored(e)
    if (!p) return

    // Clicking away from text that is being typed finishes it first.
    if (activeEdit && !commitEdit()) return

    if (mode === 'draw') {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      gesture.current = { kind: 'draw' }
      strokeRef.current = [p]
      setStroke([p])
      return
    }

    if (mode === 'sign') {
      e.preventDefault()
      if (!signature) {
        setPadOpen(true)
        return
      }
      const mark = placeSignature(signature, p, signWidth / 100, color, layout.page, crypto.randomUUID())
      put([...marks, mark])
      // Placed once, then it is an ordinary mark to move or resize.
      setSelectedId(mark.id)
      setMode('select')
      return
    }

    const hit = markAt(marks, p, measureLine, layout.page, 8 / layout.fit)

    if (mode === 'text') {
      // Keep the browser from moving focus off the box that opens.
      e.preventDefault()
      if (hit?.kind === 'text') {
        startEdit(hit)
      } else {
        // Centre the first line on the click rather than hanging it below.
        const y = p[1] - (textSize * LINE_HEIGHT) / 2 / layout.page.height
        setEdit({ pageId: page.id, markId: null, x: p[0], y: Math.max(0, y), text: '', size: textSize, color })
      }
      return
    }

    setSelectedId(hit?.id ?? null)
    if (hit) {
      e.currentTarget.setPointerCapture(e.pointerId)
      gesture.current = { kind: 'move', id: hit.id, from: p }
      setMoving({ id: hit.id, dx: 0, dy: 0 })
    }
  }

  function onFrameMove(e: React.PointerEvent) {
    const g = gesture.current
    const p = toStored(e)
    if (!g || !p) return
    if (g.kind === 'draw') {
      strokeRef.current = [...strokeRef.current, p]
      setStroke(strokeRef.current)
    } else {
      setMoving({ id: g.id, dx: p[0] - g.from[0], dy: p[1] - g.from[1] })
    }
  }

  function onFrameUp(e: React.PointerEvent) {
    const g = gesture.current
    gesture.current = null
    if (!g) return

    if (g.kind === 'draw') {
      const points = thinStroke(strokeRef.current, 0.002)
      strokeRef.current = []
      setStroke(null)
      const mark: DrawMark = { id: crypto.randomUUID(), kind: 'draw', points, width: penWidth, color }
      put([...marks, mark])
      return
    }

    const p = toStored(e)
    setMoving(null)
    if (!p) return
    const dx = p[0] - g.from[0]
    const dy = p[1] - g.from[1]
    // A click that did not really move leaves the mark where it was.
    if (Math.hypot(dx, dy) > 0.002) {
      put(marks.map((m) => (m.id === g.id ? moveMark(m, dx, dy) : m)))
    }
  }

  function onFrameCancel() {
    gesture.current = null
    strokeRef.current = []
    setStroke(null)
    setMoving(null)
  }

  function onDoubleClick(e: React.MouseEvent) {
    if (mode !== 'select' || !layout) return
    const p = toStored(e)
    const hit = p && markAt(marks, p, measureLine, layout.page, 8 / layout.fit)
    if (hit?.kind === 'text') startEdit(hit)
  }

  function removeSelected() {
    if (!selected) return
    setSelectedId(null)
    put(marks.filter((m) => m.id !== selected.id))
  }

  /* ---- Colour and size ---- */

  const controlKind: 'text' | 'draw' | 'sign' = activeEdit
    ? 'text'
    : selected
      ? selected.kind
      : mode === 'text' || mode === 'sign'
        ? mode
        : 'draw'

  const activeColor = activeEdit?.color ?? selected?.color ?? color
  const limits =
    controlKind === 'text' ? TEXT_SIZES : controlKind === 'sign' ? SIGN_WIDTHS : PEN_WIDTHS
  const sizeNow = activeEdit
    ? activeEdit.size
    : selected
      ? selected.kind === 'text'
        ? (adjust?.patch.size ?? selected.size)
        : selected.kind === 'sign'
          ? Math.round((adjust?.patch.width ?? selected.width) * 100)
          : (adjust?.patch.width ?? selected.width)
      : controlKind === 'text'
        ? textSize
        : controlKind === 'sign'
          ? signWidth
          : penWidth

  function chooseColor(next: string) {
    if (activeEdit) setEdit({ ...activeEdit, color: next })
    else if (selected) put(marks.map((m) => (m.id === selected.id ? { ...m, color: next } : m)))
    else setColor(next)
  }

  function chooseSize(next: number) {
    if (activeEdit) {
      setEdit({ ...activeEdit, size: next })
    } else if (selected) {
      const a: Adjust = {
        id: selected.id,
        patch:
          selected.kind === 'text'
            ? { size: next }
            : { width: selected.kind === 'sign' ? next / 100 : next },
      }
      adjustRef.current = a
      setAdjust(a)
    } else if (controlKind === 'text') {
      setTextSize(next)
    } else if (controlKind === 'sign') {
      setSignWidth(next)
    } else {
      setPenWidth(next)
    }
  }

  // A slider produces a value for every step along the way. They are shown
  // as they come and written to the page once, when it is let go.
  function commitSize() {
    const a = adjustRef.current
    adjustRef.current = null
    setAdjust(null)
    if (a) put(marks.map((m) => (m.id === a.id ? withPatch(m, a.patch) : m)))
  }

  /* ---- Crop ---- */

  const current: Crop = live ?? rotateCrop(page.crop ?? NO_CROP, page.rotation)

  const commitCrop = (onScreen: Crop) =>
    usePages.getState().setCrop([page.id], tidyCrop(unrotateCrop(onScreen, page.rotation)))

  /* ---- Moving between pages and modes ---- */

  function go(to: number) {
    if (!commitEdit()) return
    const target = usePages.getState().pages[to]
    if (target) useViewer.getState().open(target.id)
  }

  function chooseMode(next: Mode) {
    if (!commitEdit()) return
    onFrameCancel()
    if (next !== 'select') setSelectedId(null)
    setMode(next)
    // The first time, there is nothing to place until one is drawn.
    if (next === 'sign' && !signature) setPadOpen(true)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    // Sliders and text boxes use these keys themselves.
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return

    if (selected && !activeEdit) {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        removeSelected()
        return
      }
      if (e.key === 'Enter' && selected.kind === 'text') {
        e.preventDefault()
        startEdit(selected)
        return
      }
      // Arrow keys nudge the selected mark instead of changing page.
      const step = e.shiftKey ? 0.02 : 0.005
      const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
      const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
      if (dx !== 0 || dy !== 0) {
        e.preventDefault()
        put(marks.map((m) => (m.id === selected.id ? moveMark(m, dx, dy) : m)))
        return
      }
    }

    if (e.key === 'ArrowLeft') go(index - 1)
    else if (e.key === 'ArrowRight') go(index + 1)
  }

  // Jumping between the pages that match the search, when there is one.
  const allPages = usePages((s) => s.pages)
  const allHits = useSearch((s) => s.results.hits)
  const matchingIds = allPages.filter((p) => allHits.has(pageKey(p))).map((p) => p.id)
  const at = matchingIds.indexOf(page.id)
  const nextMatch = (by: 1 | -1) => {
    if (matchingIds.length === 0 || !commitEdit()) return
    const wrapped = at === -1 ? (by === 1 ? 0 : matchingIds.length - 1) : (at + by + matchingIds.length) % matchingIds.length
    useViewer.getState().open(matchingIds[wrapped])
  }

  const rotate = (by: 90 | -90) => usePages.getState().rotate([page.id], by)

  const kept = fullSize && {
    w: fullSize.w * (1 - current.left - current.right),
    h: fullSize.h * (1 - current.top - current.bottom),
  }

  // A box around the selected mark.
  const outline = (() => {
    if (!layout || !selected || activeEdit) return null
    const mark = visible.find((m) => m.id === selected.id)
    if (!mark) return null
    const b = markBounds(mark, measureLine, layout.page)
    const corners = [
      toFrame([b.left, b.top]),
      toFrame([b.right, b.top]),
      toFrame([b.right, b.bottom]),
      toFrame([b.left, b.bottom]),
    ]
    const xs = corners.map((c) => c.left)
    const ys = corners.map((c) => c.top)
    return {
      left: `${Math.min(...xs)}%`,
      top: `${Math.min(...ys)}%`,
      width: `${Math.max(...xs) - Math.min(...xs)}%`,
      height: `${Math.max(...ys) - Math.min(...ys)}%`,
    }
  })()

  const showOptions =
    mode === 'text' || mode === 'draw' || mode === 'sign' || selected !== undefined || activeEdit !== null

  return (
    <>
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
            {ranges && ` · ${ranges.length} ${ranges.length === 1 ? 'match' : 'matches'}`}
              {sourceName && ` · ${sourceName}`}
            </span>
          </p>
  
          <div className="viewer-tools">
          {matchingIds.length > 0 && (
            <>
              <button type="button" className="btn" onClick={() => nextMatch(-1)} title="The previous page that matches the search">
                Previous match
              </button>
              <button type="button" className="btn" onClick={() => nextMatch(1)} title="The next page that matches the search">
                Next match
              </button>
            </>
          )}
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
              className="btn btn--icon"
              onClick={() => dialog.current?.close()}
              aria-label="Close"
              title="Close"
            >
              <CloseIcon />
            </button>
          </div>
  
          <div className="viewer-toolrow">
            <div className="viewer-modes" role="group" aria-label="Tool">
              {MODES.map((m) => (
                <button
                  key={m.mode}
                  type="button"
                  className={mode === m.mode ? 'btn btn--primary' : 'btn'}
                  aria-pressed={mode === m.mode}
                  onClick={() => chooseMode(m.mode)}
                >
                  {m.label}
                </button>
              ))}
            </div>
  
            <p className="viewer-hint">{HINTS[mode]}</p>
  
            {cropping && (
              <div className="viewer-options">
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
                    usePages.getState().setCrop(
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
  
            {!cropping && showOptions && (
              <div className="viewer-options">
                <div className="swatches" role="group" aria-label="Colour">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="swatch"
                      style={{ background: c }}
                      aria-label={`Colour ${c}`}
                      aria-pressed={activeColor === c}
                      // Keep text that is being typed from losing focus.
                      onMouseDown={(e) => activeEdit && e.preventDefault()}
                      onClick={() => chooseColor(c)}
                    />
                  ))}
                </div>
                <label className="viewer-slider">
                  <span>
                    {controlKind === 'draw' ? 'Thickness' : 'Size'}{' '}
                    <output>{sizeNow} {controlKind === 'sign' ? '%' : 'pt'}</output>
                  </span>
                  <input
                    type="range"
                    min={limits.min}
                    max={limits.max}
                    step={1}
                    value={sizeNow}
                    onChange={(e) => chooseSize(Number(e.target.value))}
                    onPointerUp={commitSize}
                    onKeyUp={commitSize}
                    onBlur={commitSize}
                  />
                </label>
                {mode === 'sign' && (
                  <>
                    <button type="button" className="btn" onClick={() => setPadOpen(true)}>
                      {signature ? 'Draw a new signature' : 'Draw signature'}
                    </button>
                    {signature && (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          setSignature(null)
                          saveSignature(null)
                        }}
                        title="Remove the signature saved in this browser"
                      >
                        Forget it
                      </button>
                    )}
                  </>
                )}
                {selected && !activeEdit && (
                  <button type="button" className="btn" onClick={removeSelected}>
                    Delete
                  </button>
                )}
              </div>
            )}
  
            {badCharacters.length > 0 && (
              <p className="viewer-warning" role="alert">
                The PDF font cannot draw {badCharacters.join(' ')}. Letters such as ă, ș and ț are
                not included.
              </p>
            )}
          </div>
        </header>
  
        <div ref={stage} className="viewer-stage">
          {failed && <p className="viewer-error">Could not draw this page.</p>}
          <div
            ref={frame}
            className={`viewer-frame viewer-frame--${mode}`}
            style={shown ? { width: shown.w, height: shown.h } : { visibility: 'hidden' }}
            onPointerDown={onFrameDown}
            onPointerMove={onFrameMove}
            onPointerUp={onFrameUp}
            onPointerCancel={onFrameCancel}
            onDoubleClick={onDoubleClick}
          >
            <canvas ref={canvas} />

          {hits.length > 0 && (
            <div className="find-layer" aria-hidden="true">
              {hits.map((r, i) => {
                const a = toFrame([r.left, r.top])
                const b = toFrame([r.right, r.bottom])
                return (
                  <i
                    key={i}
                    className="find-hit"
                    style={{
                      left: `${Math.min(a.left, b.left)}%`,
                      top: `${Math.min(a.top, b.top)}%`,
                      width: `${Math.abs(b.left - a.left)}%`,
                      height: `${Math.abs(b.top - a.top)}%`,
                    }}
                  />
                )
              })}
            </div>
          )}
  
            {outline && <i className="mark-outline" style={outline} />}
  
            {activeEdit && layout && (
              <TextEditor
                {...toFrame([activeEdit.x, activeEdit.y])}
                rotation={layout.place.rotation}
                size={activeEdit.size}
                color={activeEdit.color}
                fit={layout.fit}
                text={activeEdit.text}
                invalid={badCharacters.length > 0}
                onChange={(text) => setEdit({ ...activeEdit, text })}
                onCommit={commitEdit}
                onCancel={() => setEdit(null)}
              />
            )}
  
            {cropping && (
              <CropOverlay crop={current} frame={frame} onLive={setLive} onCommit={commitCrop} />
            )}
          </div>
        </div>
      </dialog>
      {padOpen && (
        <SignatureDialog
          onClose={() => setPadOpen(false)}
          onUse={(next, keep) => {
            setSignature(next)
            if (keep) saveSignature(next)
            setPadOpen(false)
          }}
        />
      )}
    </>
  )
}
