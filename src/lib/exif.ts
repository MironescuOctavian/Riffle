/**
 * Reads the EXIF orientation of a JPEG, 1 to 8. Returns 1 ("upright") when
 * there is none or the data cannot be read.
 *
 * Phone cameras store photos sensor-side up and record the turn needed in
 * this tag. Anything that ignores it shows those photos sideways.
 */
export function jpegOrientation(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const length = bytes.byteLength

  if (length < 4 || view.getUint16(0) !== 0xffd8) return 1

  let offset = 2
  while (offset + 4 <= length) {
    if (bytes[offset] !== 0xff) return 1
    const marker = bytes[offset + 1]

    // 0xFF can be repeated as padding before a marker.
    if (marker === 0xff) {
      offset++
      continue
    }
    // Start of scan: the image data follows and no more metadata does.
    if (marker === 0xda || marker === 0xd9) return 1

    const size = view.getUint16(offset + 2)
    if (marker === 0xe1) {
      const found = orientationFromApp1(view, offset + 4, Math.min(offset + 2 + size, length))
      if (found !== null) return found
    }
    offset += 2 + size
  }
  return 1
}

// `start` is the first byte after the segment length, `end` is one past
// its last byte.
function orientationFromApp1(view: DataView, start: number, end: number): number | null {
  // "Exif\0\0"
  if (end - start < 14 || view.getUint32(start) !== 0x45786966 || view.getUint16(start + 4) !== 0) {
    return null
  }

  const tiff = start + 6
  const byteOrder = view.getUint16(tiff)
  if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) return null
  const little = byteOrder === 0x4949

  if (view.getUint16(tiff + 2, little) !== 42) return null
  const entries = tiff + view.getUint32(tiff + 4, little)
  if (entries + 2 > end) return null

  const count = view.getUint16(entries, little)
  for (let i = 0; i < count; i++) {
    const entry = entries + 2 + i * 12
    if (entry + 12 > end) return null
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little)
      return value >= 1 && value <= 8 ? value : 1
    }
  }
  return null
}
