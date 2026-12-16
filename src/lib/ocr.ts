import type { Worker as TesseractWorker } from 'tesseract.js'
import { describePage, renderRegion } from './pageView'
import { getOpenDocument } from './pdfjs'
import type { OcrPage, OcrWord } from './ocrLayer'
import type { Language } from './ocrLanguages'
import { bestReading, type Reading, type Turn } from './ocrOrientation'

// Everything the recogniser needs comes with the app, so no page is ever
// sent anywhere: the engine, its worker script and the language files.
// 200 dpi reads small print well without making the pictures huge.
const SCALE = 200 / 72
const MAX_SIDE = 4000

/** A recogniser for the languages, which has to be ended with `stop`. */
export async function startEngine(languages: Language[]) {
  const [{ createWorker }, workerPath, corePath] = await Promise.all([
    import('tesseract.js'),
    import('tesseract.js/dist/worker.min.js?url').then((m) => m.default),
    import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url').then((m) => m.default),
  ])
  const absolute = (path: string) => new URL(path, location.href).href
  const worker: TesseractWorker = await createWorker(languages, 1, {
    workerPath: absolute(workerPath),
    corePath: absolute(corePath),
    // Served from /ocr/ by the build, see vite.config.ts.
    langPath: absolute(`${import.meta.env.BASE_URL}ocr`),
    cacheMethod: 'none',
  })
  return {
    async read(canvas: HTMLCanvasElement): Promise<Reading<OcrWord>> {
      const { data } = await worker.recognize(canvas, {}, { blocks: true })
      const words: OcrWord[] = []
      for (const block of data.blocks ?? [])
        for (const paragraph of block.paragraphs)
          for (const line of paragraph.lines)
            for (const word of line.words) {
              const text = word.text.trim()
              if (!text || word.confidence < 30) continue
              words.push({
                text,
                left: word.bbox.x0 / canvas.width,
                top: word.bbox.y0 / canvas.height,
                right: word.bbox.x1 / canvas.width,
                bottom: word.bbox.y1 / canvas.height,
              })
            }
      return { words, confidence: data.confidence }
    },
    stop: () => worker.terminate(),
  }
}

// A copy of the picture turned clockwise.
function turned(picture: HTMLCanvasElement, turn: Turn): HTMLCanvasElement {
  if (turn === 0) return picture
  const canvas = document.createElement('canvas')
  canvas.width = turn % 180 === 0 ? picture.width : picture.height
  canvas.height = turn % 180 === 0 ? picture.height : picture.width
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not get a 2D canvas')
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate((turn * Math.PI) / 180)
  context.drawImage(picture, -picture.width / 2, -picture.height / 2)
  return canvas
}

/** Reads one page of a source from a picture of it, as the PDF shows it. */
export async function readPage(
  engine: Awaited<ReturnType<typeof startEngine>>,
  sourceId: string,
  pageIndex: number,
): Promise<OcrPage> {
  const pdfPage = await (await getOpenDocument(sourceId)).getPage(pageIndex + 1)
  // The picture is of the whole page without our rotation, crop or marks, so
  // the boxes are in the frame the text layer is written in.
  const item = { id: '', sourceId, pageIndex, rotation: 0 as const }
  const info = describePage(pdfPage, item, false)
  const scale = Math.min(SCALE, MAX_SIDE / Math.max(info.width, info.height))

  const canvas = document.createElement('canvas')
  await renderRegion(pdfPage, item, scale, canvas, { crop: false, marks: false, intent: 'print' }).promise
  const { turn, words } = await bestReading(async (turn) => {
    const picture = turned(canvas, turn)
    const reading = await engine.read(picture)
    if (picture !== canvas) picture.width = picture.height = 0
    return reading
  })
  canvas.width = canvas.height = 0
  return { pageIndex, words, turn }
}
