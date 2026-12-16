// Text in scripts the bundled fonts do not have (Cyrillic, Greek, Arabic,
// Hindi, Chinese, emoji...) is drawn by the browser, which has the system's
// fonts and knows how each script joins and runs, and goes into the PDF as a
// picture.

// Pixels the letters are drawn at, enough to stay sharp as a large watermark.
const SIZE = 160
const PAD = 16

/** A line of text as a picture. The measures are in units of the font size. */
export type TextPicture = {
  png: Uint8Array
  width: number
  height: number
  /** From the picture's left edge to where the text starts. */
  left: number
  /** From the picture's bottom edge up to the baseline. */
  bottom: number
}

export type Painter = {
  measure(text: string, bold: boolean): number
  paint(text: string, bold: boolean, color: string): Promise<TextPicture>
}

function context(canvas: OffscreenCanvas, bold: boolean) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not get a 2D canvas')
  ctx.font = `${bold ? 700 : 400} ${SIZE}px "Noto Sans", sans-serif`
  return ctx
}

function canvas(width: number, height: number) {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('These characters cannot be drawn in this browser')
  }
  return new OffscreenCanvas(width, height)
}

export const browserPainter: Painter = {
  measure: (text, bold) => context(canvas(1, 1), bold).measureText(text).width / SIZE,

  async paint(text, bold, color) {
    const measured = context(canvas(1, 1), bold).measureText(text)
    const ascent = Math.ceil(measured.actualBoundingBoxAscent)
    const descent = Math.ceil(measured.actualBoundingBoxDescent)
    const sheet = canvas(Math.ceil(measured.width) + 2 * PAD, ascent + descent + 2 * PAD)
    const ctx = context(sheet, bold)
    ctx.fillStyle = color
    ctx.fillText(text, PAD, PAD + ascent)
    const blob = await sheet.convertToBlob({ type: 'image/png' })
    return {
      png: new Uint8Array(await blob.arrayBuffer()),
      width: sheet.width / SIZE,
      height: sheet.height / SIZE,
      left: PAD / SIZE,
      bottom: (PAD + descent) / SIZE,
    }
  },
}
