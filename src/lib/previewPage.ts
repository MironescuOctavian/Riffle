import type { ExportOptions } from './stamp'
import { closeDocument, getOpenDocument, openDocument } from './pdfjs'

/** Draws the first page of the PDF in `bytes` onto `target`, `width` CSS pixels wide. */
export async function drawPreview(bytes: Uint8Array, target: HTMLCanvasElement, width: number) {
  const id = `preview-${crypto.randomUUID()}`
  try {
    const doc = await openDocument(id, bytes)
    const page = await doc.getPage(1)
    const natural = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: (width * window.devicePixelRatio) / natural.width })

    // Draw off screen and copy over at the end, so a preview that is
    // replaced while the next one renders never shows a blank frame.
    const buffer = document.createElement('canvas')
    buffer.width = Math.floor(viewport.width)
    buffer.height = Math.floor(viewport.height)
    await page.render({ canvas: buffer, viewport, intent: 'print' }).promise

    target.width = buffer.width
    target.height = buffer.height
    target.getContext('2d')?.drawImage(buffer, 0, 0)
  } finally {
    closeDocument(id)
  }
}

/** The title, author, subject and keywords a file already has. */
export async function readProperties(sourceId: string): Promise<ExportOptions['properties']> {
  const { info } = await (await getOpenDocument(sourceId)).getMetadata()
  const field = (key: string) => {
    const value = (info as Record<string, unknown> | undefined)?.[key]
    return typeof value === 'string' ? value : ''
  }
  return {
    title: field('Title'),
    author: field('Author'),
    subject: field('Subject'),
    keywords: field('Keywords'),
  }
}
