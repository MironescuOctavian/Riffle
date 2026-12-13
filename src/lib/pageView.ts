import type { PDFPageProxy } from 'pdfjs-dist'
import type { PageItem } from '../store/types'
import { NO_CROP, rotateCrop } from './crop'

/**
 * How a page looks once its rotation and crop are applied, in PDF points
 * (1/72 inch). `width` and `height` are the whole page as displayed, the
 * `crop` ones the part that is kept.
 */
export function describePage(
  pdfPage: Pick<PDFPageProxy, 'rotate' | 'getViewport'>,
  item: PageItem,
  withCrop = true,
) {
  // Some PDFs carry their own rotation, ours is applied on top of it.
  const rotation = (pdfPage.rotate + item.rotation) % 360
  const { width, height } = pdfPage.getViewport({ scale: 1, rotation })
  const inset = withCrop && item.crop ? rotateCrop(item.crop, item.rotation) : NO_CROP

  return {
    rotation,
    width,
    height,
    inset,
    cropWidth: width * (1 - inset.left - inset.right),
    cropHeight: height * (1 - inset.top - inset.bottom),
  }
}

/**
 * Draws the visible part of a page onto `canvas`, which is resized to fit.
 * The whole page is laid out at `scale` and shifted so that only the kept
 * part lands on the canvas. Pass `crop: false` to draw the whole page.
 */
export function renderRegion(
  pdfPage: PDFPageProxy,
  item: PageItem,
  scale: number,
  canvas: HTMLCanvasElement,
  options: { crop?: boolean; intent?: 'display' | 'print' } = {},
) {
  const info = describePage(pdfPage, item, options.crop ?? true)

  canvas.width = Math.max(1, Math.round(info.cropWidth * scale))
  canvas.height = Math.max(1, Math.round(info.cropHeight * scale))

  const viewport = pdfPage.getViewport({
    scale,
    rotation: info.rotation,
    offsetX: -info.inset.left * info.width * scale,
    offsetY: -info.inset.top * info.height * scale,
  })
  return pdfPage.render({ canvas, viewport, intent: options.intent })
}
