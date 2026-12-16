import { isHeic, isSvg } from './fileTypes'
import { decodeBitmap, fromBitmap, type Decode, type Decoded } from './imagePdf'

// The formats that can only be read on the page: drawings, which need an
// <img>, and iPhone photos, which most browsers need a decoder for.

async function decodeSvg(file: File): Promise<Decoded> {
  const url = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }))
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
  // A drawing without a width and height of its own reports zero.
  const viewBox = (await file.text()).match(/viewBox\s*=\s*["']\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)/)
  return {
    width: image.naturalWidth || Number(viewBox?.[1]) || 600,
    height: image.naturalHeight || Number(viewBox?.[2]) || 600,
    draw: (context, width, height) => context.drawImage(image, 0, 0, width, height),
    close: () => URL.revokeObjectURL(url),
  }
}

export const decodeOnPage: Decode = async (file) => {
  if (isSvg(file)) return decodeSvg(file)
  try {
    return await decodeBitmap(file)
  } catch (err) {
    if (!isHeic(file)) throw err
    // Only Safari reads HEIC itself. Elsewhere a decoder is fetched, once one turns up.
    const { heicTo } = await import('heic-to')
    return fromBitmap(await heicTo({ blob: file, type: 'bitmap' }))
  }
}
