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

/** A drawing and a tiny iPhone-style photo, the two formats that need converting. */
export const svg = {
  name: 'drawing.svg',
  mimeType: 'image/svg+xml',
  buffer: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect x="20" y="20" width="160" height="60" fill="#333"/></svg>',
  ),
}

export const heic = {
  name: 'IMG_0001.HEIC',
  mimeType: '',
  buffer: Buffer.from(
    'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAVZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAABegABAAAAAAAAAXMAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAA5waXRtAAAAAAABAAAA1mlwcnAAAAC3aXBjbwAAAHhodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQArQgEBA3AAAAMAkAAAAwAAAwAeoDCBBZbqSSmubgIaDAgAAAMAyAAAAwAIQGIAAQAHRAHBcrAiQAAAABNjb2xybmNseAABAA0ABoAAAAAUaXNwZQAAAAAAAABgAAAAQAAAABBwaXhpAAAAAAMICAgAAAAXaXBtYQAAAAAAAAABAAEEgQIDBAAAAXttZGF0AAABbygBrwng4uD9IHeoTdvHwvW//3d3ofG1SMYQP/5Qt/sNWMX+4PpB4WhL/dn9jHycC3377EX7WV8+DfUP7/E16/StAA+sf813RE4CjjVD/EMrqe7hPxrObr1FdWailcS9k3KPUxKU6BPXtSIgSHxUm4EmtxGGA/vvw2aIjZ3zdGdEfawKfgnDX4bYl89KWmmWGSDddOQ7iGvH1rjw6MyHbKqj+IN+PtlVepnxuN66eSjNqlQ0gWDSXb03R8gvK2Uvy0zvdE+3Hxomd6BuRiYbXdeOhrIUZucz4whhwh0/nXTd1KPRl5iVViugBV2Bw9v5hoAvdGAzCROGweJp7nBwdqPd40DpfNB3wYGaP/8w6yU7iWeTT9OM1almxvNoektZPkeNaxykzf3bKIUP7MfN+R8Be9W5aHXASmV0UTm7iCgN2/n1EcuXEDlUAxBxbwbXgKf4YSTLDsmcG4dBZhE5mbA6RsZYZbdCO3MMHky0b2A=',
    'base64',
  ),
}
