import { useEffect, useState } from 'react'
import { measureLine } from '../lib/pageView'
import { getPageText, matchRects, type Rect } from '../lib/pageText'
import type { Range } from '../lib/search'
import type { PageItem } from '../store/types'

const NONE: Rect[] = []

/**
 * Where the search matches are on a page, as boxes, once its text has been
 * read. `ranges` are the matches in the page's text.
 */
export function useFindRects(page: PageItem, ranges: Range[] | undefined): Rect[] {
  const [found, setFound] = useState<{ ranges: Range[]; rects: Rect[] } | null>(null)

  useEffect(() => {
    if (!ranges) return
    let cancelled = false
    getPageText(page.sourceId, page.pageIndex).then(
      (text) => {
        if (cancelled) return
        // Letters differ in width, so the box of a match inside a line is
        // placed by measuring the letters before it.
        const rects = matchRects(text, ranges, (piece) => measureLine(piece, 10))
        setFound({ ranges, rects })
      },
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [ranges, page.sourceId, page.pageIndex])

  // Boxes belong to the matches they were made for, never to older ones.
  return found && found.ranges === ranges ? found.rects : NONE
}
