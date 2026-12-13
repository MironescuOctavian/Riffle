import { useEffect, useRef, useState } from 'react'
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

export function PageThumb({ page, number, origin, matches }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  // Until the page is measured, guess A4 so the grid does not jump around.
  const [ratio, setRatio] = useState(1 / 1.414)

  useEffect(() => {
    const el = box.current
    const target = canvas.current
    if (!el || !target) return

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
      setRatio(info.cropWidth / info.cropHeight)

      const task = renderRegion(pdfPage, page, (THUMB_WIDTH * dpr) / info.cropWidth, canvasEl)
      render = task
      try {
        await task.promise
      } catch (err) {
        if (err instanceof Error && err.name === 'RenderingCancelledException') return
        throw err
      }
    }

    // Only paint pages that are close to being on screen. A 300 page
    // document would otherwise render everything up front.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        void draw(target)
      },
      { rootMargin: '300px' },
    )
    observer.observe(el)

    return () => {
      cancelled = true
      observer.disconnect()
      render?.cancel()
    }
    // The store only replaces a page's object when that page is edited, so
    // this redraws exactly when the picture could have changed.
  }, [page])

  return (
    <figure className="thumb">
      <div ref={box} className="thumb-paper" style={{ aspectRatio: ratio }}>
        <canvas ref={canvas} aria-hidden="true" />
        {matches !== undefined && (
          <span className="thumb-hits mono" title={`${matches} ${matches === 1 ? 'match' : 'matches'}`}>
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
