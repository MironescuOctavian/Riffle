import { PDFDocument, StandardFonts } from 'pdf-lib'

/** A PDF with one line of text per page. */
export async function makePdf(lines: string[], name = 'file.pdf') {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (const line of lines) {
    doc.addPage([300, 200]).drawText(line, { x: 40, y: 100, size: 24, font })
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}
