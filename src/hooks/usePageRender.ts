import { useEffect, useRef, useState, type RefObject } from 'react'
import { describePage, placementFor, renderRegion } from '../lib/pageView'
import { getOpenDocument } from '../lib/pdfjs'
import type { Layout } from '../lib/viewLayout'
import type { PageItem } from '../store/types'

// The biggest the picture is drawn on either side. A canvas has limits, and
// there is nothing to see beyond a screen's worth of detail.
const LONGEST_SIDE = 4000

type Size = { w: number; h: number }

/**
 * Draws a page as large as it fits in `stage` and keeps it up to date as the
 * stage is resized. The page comes without marks, in `base`, because marks
 * change far more often than the page does and are painted over it.
 */
export function usePageRender(stage: RefObject<HTMLElement | null>, view: PageItem) {
  const base = useRef<HTMLCanvasElement | null>(null)
  const [stageSize, setStageSize] = useState<Size | null>(null)
  const [layout, setLayout] = useState<Layout | null>(null)
  // The size on screen of the kept part, and the whole page in points.
  const [shown, setShown] = useState<Size | null>(null)
  const [fullSize, setFullSize] = useState<Size | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const watcher = new ResizeObserver(([entry]) =>
      setStageSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [stage])

  useEffect(() => {
    if (!stageSize || stageSize.w < 20 || stageSize.h < 20) return

    let cancelled = false
    let task: { cancel: () => void } | undefined

    async function draw(size: Size) {
      try {
        const doc = await getOpenDocument(view.sourceId)
        const pdfPage = await doc.getPage(view.pageIndex + 1)
        if (cancelled) return

        const info = describePage(pdfPage, view)
        const fit = Math.min(size.w / info.cropWidth, size.h / info.cropHeight)
        let scale = fit * Math.min(window.devicePixelRatio || 1, 2)
        const longest = Math.max(info.cropWidth, info.cropHeight) * scale
        if (longest > LONGEST_SIDE) scale *= LONGEST_SIDE / longest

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

  return { base, layout, shown, fullSize, failed }
}
