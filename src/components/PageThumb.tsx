import { useEffect, useRef, useState } from 'react'
import { getOpenDocument } from '../lib/pdfjs'
import type { PageItem } from '../store/types'
import './PageThumb.css'

const THUMB_WIDTH = 220

type Props = {
  page: PageItem
  number: number
  // Only given when more than one file is loaded.
  origin?: { name: string; color: string }
}

export function PageThumb({ page, number, origin }: Props) {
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

      // Some PDFs carry their own rotation, ours is applied on top of it.
      const rotation = (pdfPage.rotate + page.rotation) % 360
      const base = pdfPage.getViewport({ scale: 1, rotation })
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const viewport = pdfPage.getViewport({
        scale: (THUMB_WIDTH * dpr) / base.width,
        rotation,
      })

      canvasEl.width = Math.floor(viewport.width)
      canvasEl.height = Math.floor(viewport.height)
      setRatio(base.width / base.height)

      const task = pdfPage.render({ canvas: canvasEl, viewport })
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
  }, [page.sourceId, page.pageIndex, page.rotation])

  return (
    <figure className="thumb">
      <div ref={box} className="thumb-paper" style={{ aspectRatio: ratio }}>
        <canvas ref={canvas} />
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
