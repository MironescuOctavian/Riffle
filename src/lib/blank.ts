import { PDFDocument } from 'pdf-lib'

// A4 in PDF points.
export const A4 = { width: 595.28, height: 841.89 } as const

export async function makeBlankPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.addPage([A4.width, A4.height])
  return doc.save()
}
