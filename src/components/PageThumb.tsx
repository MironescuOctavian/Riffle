import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getOpenDocument } from '../lib/pdfjs'
import { describePage, renderRegion } from '../lib/pageView'
import type { PageItem } from '../store/types'
import './PageThumb.css'

const THUMB_WIDTH = 220

type Props = {
  page: PageItem
  number: number
  // Only given when more than one file is loaded.
  origin?: { name: string; color: string }
  // How many times the search matches on this page, if it does.
  matches?: number
}

// What is known about a page's shape, so a thumbnail that was scrolled
// away keeps its space and the grid does not jump when it comes back.
const shapes = new WeakMap<PageItem, number>()
const A4 = 1 / 1.414

export function PageThumb({ page, number, origin, matches }: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ratio, setRatio] = useState(() => shapes.get(page) ?? A4)
  // Only pages that are close to the screen get a canvas. A 900 page
  // document would otherwise keep 900 bitmaps in memory.
  const [near, setNear] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: '600px',
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const target = canvas.current
    if (!near || !target) return

    let cancelled = false
    let render: { cancel: () => void } | undefined

    async function draw(canvasEl: HTMLCanvasElement) {
      const doc = await getOpenDocument(page.sourceId)
      const pdfPage = await doc.getPage(page.pageIndex + 1)
      if (cancelled) return

      // Size the thumbnail by the part that is kept, so a cropped page
      // shows as the shape it will have.
      const info = describePage(pdfPage, page)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const shape = info.cropWidth / info.cropHeight
      shapes.set(page, shape)
      setRatio(shape)

      const task = renderRegion(pdfPage, page, (THUMB_WIDTH * dpr) / info.cropWidth, canvasEl)
      render = task
      try {
        await task.promise
      } catch (err) {
        if (err instanceof Error && err.name === 'RenderingCancelledException') return
        throw err
      }
    }
    void draw(target)

    return () => {
      cancelled = true
      render?.cancel()
    }
    // The store only replaces a page's object when that page is edited, so
    // this redraws exactly when the picture could have changed.
  }, [page, near])

  return (
    <figure className="thumb">
      <div ref={box} className="thumb-paper" style={{ aspectRatio: ratio }}>
        {near && <canvas ref={canvas} aria-hidden="true" />}
        {matches !== undefined && (
          <span className="thumb-hits mono" title={t('grid.matchesTitle', { count: matches })}>
            {matches}
          </span>
        )}
      </div>
      <figcaption>
        <span className="thumb-number mono">{number}</span>
        {origin && (
          <span className="thumb-origin" title={origin.name}>
            <i className="thumb-dot" style={{ background: origin.color }} />
            {origin.name}
          </span>
        )}
      </figcaption>
    </figure>
  )
}
