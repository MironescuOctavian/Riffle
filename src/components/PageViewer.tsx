import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFindRects } from '../hooks/useFindRects'
import { usePageRender } from '../hooks/usePageRender'
import { NO_CROP, rotateCrop, tidyCrop, unrotateCrop } from '../lib/crop'
import {
  COLORS,
  HIGHLIGHT_COLORS,
  LINE_HEIGHT,
  PEN_WIDTHS,
  SHAPE_WIDTHS,
  SIGN_WIDTHS,
  TEXT_SIZES,
  markAt,
  markBounds,
  isTiny,
  moveMark,
  thinStroke,
  unsupportedInMarks,
  type Point,
} from '../lib/marks'
import { measureLine, paintMarks } from '../lib/pageView'
import { loadSignature, placeSignature, saveSignature, type Signature } from '../lib/signature'
import { boxInFrame, pointInFrame, pointOnPage } from '../lib/viewLayout'
import { usePages } from '../store/pagesStore'
import { pageKey, useMatches, useSearch } from '../store/searchStore'
import type { Crop, DrawMark, Mark, PageItem, ShapeKind, ShapeMark, TextMark } from '../store/types'
import { useViewer } from '../store/viewerStore'
import { CropOverlay } from './CropOverlay'
import { SignatureDialog } from './SignatureDialog'
import { TextEditor } from './TextEditor'
import { ViewerBar } from './ViewerBar'
import { CropActions, MarkOptions } from './ViewerOptions'
import {
  isShapeMode,
  withPatch,
  type Adjust,
  type Edit,
  type Gesture,
  type Mode,
  type ShapeDrag,
} from './viewerModes'
import './PageViewer.css'

const EMPTY: Mark[] = []

const mm = (points: number) => Math.round((points * 25.4) / 72)

// How close, in screen pixels, a click has to be to a thin line to grab it.
const GRAB = 8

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
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const strokeRef = useRef<Point[]>([])
  const adjustRef = useRef<Adjust | null>(null)

  const sourceName = usePages((s) => s.sources[page.sourceId]?.name)

  const [mode, setMode] = useState<Mode>('select')
  const cropping = mode === 'crop'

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
  const { base, layout, shown, fullSize, failed } = usePageRender(stage, view)

  // The crop while a handle is being dragged. It only goes into the store,
  // and so into undo, when the drag ends.
  const [live, setLive] = useState<Crop | null>(null)

  // Marks. What is in progress (a stroke being drawn, a mark being dragged,
  // a size being adjusted) is kept here and only goes into the store when
  // the gesture ends, so each one is a single undo step.
  const [color, setColor] = useState(COLORS[0])
  const [textSize, setTextSize] = useState<number>(TEXT_SIZES.default)
  const [highlightColor, setHighlightColor] = useState(HIGHLIGHT_COLORS[0])
  const [penWidth, setPenWidth] = useState<number>(PEN_WIDTHS.default)
  const [shapeWidth, setShapeWidth] = useState<number>(SHAPE_WIDTHS.default)
  const [signWidth, setSignWidth] = useState<number>(SIGN_WIDTHS.default)
  const [signature, setSignature] = useState<Signature | null>(loadSignature)
  const [padOpen, setPadOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [stroke, setStroke] = useState<Point[] | null>(null)
  const [drag, setDrag] = useState<ShapeDrag | null>(null)
  const dragRef = useRef<ShapeDrag | null>(null)
  const [moving, setMoving] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const [adjust, setAdjust] = useState<Adjust | null>(null)
  const [edit, setEdit] = useState<Edit | null>(null)

  const marks = page.marks ?? EMPTY
  const activeEdit = edit && edit.pageId === page.id ? edit : null
  const editingId = activeEdit?.markId ?? null
  const selected = mode === 'select' ? marks.find((m) => m.id === selectedId) : undefined

  const ranges = useMatches(page)
  const hits = useFindRects(page, ranges)

  // Mounted only while a page is open, so open it straight away.
  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
  }, [])

  /* ---- Drawing the page ---- */

  // A shape from a drag, in the colour and thickness of its tool.
  const shapeFrom = useCallback(
    (d: ShapeDrag, id: string): ShapeMark => ({
      id,
      kind: 'shape',
      shape: d.shape,
      x1: d.from[0],
      y1: d.from[1],
      x2: d.to[0],
      y2: d.to[1],
      width: shapeWidth,
      color: d.shape === 'redact' ? '#000000' : d.shape === 'highlight' ? highlightColor : color,
    }),
    [shapeWidth, highlightColor, color],
  )

  // The marks as they are right now, including what is half done.
  const visible = useMemo(() => {
    let list = editingId ? marks.filter((m) => m.id !== editingId) : marks
    if (adjust) list = list.map((m) => (m.id === adjust.id ? withPatch(m, adjust.patch) : m))
    if (moving) list = list.map((m) => (m.id === moving.id ? moveMark(m, moving.dx, moving.dy) : m))
    if (stroke) {
      const drawing: DrawMark = { id: 'drawing', kind: 'draw', points: stroke, width: penWidth, color }
      list = [...list, drawing]
    }
    if (drag) list = [...list, shapeFrom(drag, 'drawing')]
    return list
  }, [marks, editingId, adjust, moving, stroke, drag, penWidth, color, shapeFrom])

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
  }, [base, layout, visible])

  /* ---- Marks ---- */

  const put = (next: Mark[]) => usePages.getState().setMarks(page.id, next)

  // A point on the screen as a fraction of the stored page.
  function toStored(e: { clientX: number; clientY: number }): Point | null {
    const el = frame.current
    return el && layout ? pointOnPage(layout, el.getBoundingClientRect(), e) : null
  }

  const unsupported = (text: string) =>
    unsupportedInMarks([{ id: '', kind: 'text', x: 0, y: 0, text, size: 1, color: '' }])
  const badCharacters = activeEdit ? unsupported(activeEdit.text) : []

  // Finishes the text being typed. Returns false if it has to stay open
  // because of characters the PDF font cannot draw.
  function commitEdit(): boolean {
    if (!activeEdit) return true
    const text = activeEdit.text.replace(/\s+$/, '')
    if (unsupported(text).length > 0) return false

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

    if (isShapeMode(mode)) {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      gesture.current = { kind: 'shape' }
      const d: ShapeDrag = { shape: mode, from: p, to: p }
      dragRef.current = d
      setDrag(d)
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

    const hit = markAt(marks, p, measureLine, layout.page, GRAB / layout.fit)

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
    } else if (g.kind === 'shape') {
      if (!dragRef.current) return
      dragRef.current = { ...dragRef.current, to: p }
      setDrag(dragRef.current)
    } else {
      setMoving({ id: g.id, dx: p[0] - g.from[0], dy: p[1] - g.from[1] })
    }
  }

  function onFrameUp(e: React.PointerEvent) {
    const g = gesture.current
    gesture.current = null
    if (!g) return

    if (g.kind === 'shape') {
      const d = dragRef.current
      dragRef.current = null
      setDrag(null)
      if (!d || !layout) return
      const p = toStored(e)
      const mark = shapeFrom(p ? { ...d, to: p } : d, crypto.randomUUID())
      // A click that did not drag leaves nothing behind.
      if (!isTiny(mark, layout.page)) put([...marks, mark])
      return
    }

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
    dragRef.current = null
    setStroke(null)
    setDrag(null)
    setMoving(null)
  }

  function onDoubleClick(e: React.MouseEvent) {
    if (mode !== 'select' || !layout) return
    const p = toStored(e)
    const hit = p && markAt(marks, p, measureLine, layout.page, GRAB / layout.fit)
    if (hit?.kind === 'text') startEdit(hit)
  }

  function removeSelected() {
    if (!selected) return
    setSelectedId(null)
    put(marks.filter((m) => m.id !== selected.id))
  }

  /* ---- Colour and size ---- */

  // Which kind of mark the colour and size controls are for: the text being
  // typed, the mark selected, or else the tool in use.
  // A selected shape is told apart by its shape, as each has its own colours.
  const controlKind: 'text' | 'draw' | 'sign' | ShapeKind = activeEdit
    ? 'text'
    : selected
      ? selected.kind === 'shape'
        ? selected.shape
        : selected.kind
      : mode === 'text' || mode === 'sign' || isShapeMode(mode)
        ? mode
        : 'draw'
  const isShape = controlKind === 'highlight' || controlKind === 'box' || controlKind === 'arrow'

  const limits =
    controlKind === 'text'
      ? TEXT_SIZES
      : controlKind === 'sign'
        ? SIGN_WIDTHS
        : isShape
          ? SHAPE_WIDTHS
          : PEN_WIDTHS

  function sizeNow() {
    if (activeEdit) return activeEdit.size
    if (selected?.kind === 'text') return adjust?.patch.size ?? selected.size
    if (selected?.kind === 'sign') return Math.round((adjust?.patch.width ?? selected.width) * 100)
    if (selected) return adjust?.patch.width ?? selected.width
    if (controlKind === 'text') return textSize
    if (controlKind === 'sign') return signWidth
    return isShape ? shapeWidth : penWidth
  }

  function chooseColor(next: string) {
    if (activeEdit) setEdit({ ...activeEdit, color: next })
    else if (selected) put(marks.map((m) => (m.id === selected.id ? { ...m, color: next } : m)))
    else if (controlKind === 'highlight') setHighlightColor(next)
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
    } else if (isShape) {
      setShapeWidth(next)
    } else {
      setPenWidth(next)
    }
  }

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

  /* ---- Moving between pages and tools ---- */

  function go(to: number) {
    if (!commitEdit()) return
    const target = usePages.getState().pages[to]
    if (target) useViewer.getState().open(target.id)
  }

  // The pages that match the search, for jumping between them.
  const allPages = usePages((s) => s.pages)
  const allHits = useSearch((s) => s.results.hits)
  const matchingIds = allPages.filter((p) => allHits.has(pageKey(p))).map((p) => p.id)

  function jumpToMatch(by: 1 | -1) {
    if (matchingIds.length === 0 || !commitEdit()) return
    const at = matchingIds.indexOf(page.id)
    const next =
      at === -1 ? (by === 1 ? 0 : matchingIds.length - 1) : (at + by + matchingIds.length) % matchingIds.length
    useViewer.getState().open(matchingIds[next])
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

  /* ---- What is shown ---- */

  const kept = fullSize && {
    w: fullSize.w * (1 - current.left - current.right),
    h: fullSize.h * (1 - current.top - current.bottom),
  }
  const details =
    (kept ? ` · ${mm(kept.w)} × ${mm(kept.h)} mm` : '') +
    (ranges ? ` · ${t('viewer.matches', { count: ranges.length })}` : '') +
    (sourceName ? ` · ${sourceName}` : '')

  // A box around the selected mark.
  const selectedMark = layout && !activeEdit ? visible.find((m) => m.id === selected?.id) : undefined
  const outline =
    layout && selectedMark ? boxInFrame(layout, markBounds(selectedMark, measureLine, layout.page)) : null

  // A redaction is always black and has no size, so there is nothing to set.
  const showOptions =
    controlKind !== 'redact' &&
    (mode === 'text' ||
    mode === 'draw' ||
    mode === 'sign' ||
    isShapeMode(mode) ||
    selected !== undefined || activeEdit !== null)

  return (
    <>
      <dialog
        ref={dialog}
        className="viewer"
        aria-label={t('viewer.pageOf', { n: index + 1, total })}
        onClose={() => useViewer.getState().close()}
        onKeyDown={onKeyDown}
      >
        <ViewerBar
          index={index}
          total={total}
          details={details}
          matchingPages={matchingIds.length}
          mode={mode}
          onMode={chooseMode}
          onGo={go}
          onMatch={jumpToMatch}
          onRotate={(by) => usePages.getState().rotate([page.id], by)}
          onClose={() => dialog.current?.close()}
          warning={
            badCharacters.length > 0
              ? t('viewer.badCharacters', { characters: badCharacters.join(' ') })
              : undefined
          }
        >
          {cropping && (
            <CropActions
              crop={page.crop}
              canCopy={total > 1}
              onReset={() => usePages.getState().setCrop([page.id], undefined)}
              onCopyToAll={() =>
                usePages.getState().setCrop(
                  usePages.getState().pages.map((p) => p.id),
                  page.crop,
                )
              }
            />
          )}
          {!cropping && showOptions && (
            <MarkOptions
              color={
                activeEdit?.color ??
                selected?.color ??
                (controlKind === 'highlight' ? highlightColor : color)
              }
              colors={controlKind === 'highlight' ? HIGHLIGHT_COLORS : COLORS}
              onColor={chooseColor}
              keepFocus={activeEdit !== null}
              slider={
                controlKind === 'highlight'
                  ? undefined
                  : {
                      label:
                        controlKind === 'text' || controlKind === 'sign'
                          ? t('viewer.options.size')
                          : t('viewer.options.thickness'),
                      unit: controlKind === 'sign' ? '%' : 'pt',
                      min: limits.min,
                      max: limits.max,
                      value: sizeNow(),
                    }
              }
              onSize={chooseSize}
              onSizeEnd={commitSize}
              signature={
                mode === 'sign'
                  ? {
                      saved: signature !== null,
                      onDraw: () => setPadOpen(true),
                      onForget: () => {
                        setSignature(null)
                        saveSignature(null)
                      },
                    }
                  : undefined
              }
              onDelete={selected && !activeEdit ? removeSelected : undefined}
            />
          )}
        </ViewerBar>

        <div
          ref={stage}
          className="viewer-stage"
          // Clicking the empty space around the page lets go of the selected mark.
          onPointerDown={(e) => e.target === e.currentTarget && setSelectedId(null)}
        >
          {failed && <p className="viewer-error">{t('viewer.failed')}</p>}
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
            <canvas ref={canvas} role="img" aria-label={t('grid.page', { n: index + 1 })} />

            {layout && hits.length > 0 && (
              <div className="find-layer" aria-hidden="true">
                {hits.map((rect, i) => {
                  const box = boxInFrame(layout, rect)
                  return (
                    <i
                      key={i}
                      className="find-hit"
                      style={{
                        left: `${box.left}%`,
                        top: `${box.top}%`,
                        width: `${box.width}%`,
                        height: `${box.height}%`,
                      }}
                    />
                  )
                })}
              </div>
            )}

            {outline && (
              <i
                className="mark-outline"
                style={{
                  left: `${outline.left}%`,
                  top: `${outline.top}%`,
                  width: `${outline.width}%`,
                  height: `${outline.height}%`,
                }}
              />
            )}

            {activeEdit && layout && (
              <TextEditor
                {...pointInFrame(layout, [activeEdit.x, activeEdit.y])}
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
