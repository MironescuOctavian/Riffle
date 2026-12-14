export type Rotation = 0 | 90 | 180 | 270

// Everything that ends up in the grid is a page of some PDF. Images and
// blank pages are turned into one-page PDFs when they are added, so the
// rest of the app does not need to know about them. `kind` only records
// where a source came from.
export type SourceKind = 'pdf' | 'image' | 'blank'

export type Source = {
  id: string
  name: string
  kind: SourceKind
  bytes: Uint8Array
  pageCount: number
  // Opened with a password the person typed. Such a file is not kept between
  // visits, as that would store an unprotected copy of it.
  decrypted?: boolean
}

// How much to cut from each edge, as a fraction of the page's width or
// height. Measured on the page as it looks with the PDF's own rotation
// applied but before ours, so turning a cropped page keeps its crop.
export type Crop = {
  left: number
  top: number
  right: number
  bottom: number
}

// Things added on top of a page. Positions are fractions of the page's
// width and height, from its top left, measured on the page as the PDF
// itself shows it and before our rotation, the same as `Crop`. Sizes are in
// PDF points, so a mark keeps its size relative to the page.
export type TextMark = {
  id: string
  kind: 'text'
  // Top left corner of the first line.
  x: number
  y: number
  text: string
  size: number
  color: string
}

export type DrawMark = {
  id: string
  kind: 'draw'
  points: [number, number][]
  width: number
  color: string
}

// A saved signature placed on the page. The strokes are kept relative to the
// signature's own box (0 to 1 across and down), so it can be resized freely.
export type SignMark = {
  id: string
  kind: 'sign'
  // Top left corner of the box.
  x: number
  y: number
  // Width as a fraction of the page's width.
  width: number
  // Height of the box divided by its width.
  ratio: number
  strokes: [number, number][][]
  // Pen thickness as a fraction of the box's width.
  ink: number
  color: string
}

// A highlight, a box or an arrow, dragged out between two corners. A
// highlight is a see-through filled box; `width` is the line thickness of
// a box or an arrow in points and is not used by a highlight. An arrow points
// at (x2, y2).
// A redaction is a solid black box; on export the page is turned into a
// picture so that what lies under the box is really gone.
export type ShapeKind = 'highlight' | 'box' | 'arrow' | 'redact'

export type ShapeMark = {
  id: string
  kind: 'shape'
  shape: ShapeKind
  x1: number
  y1: number
  x2: number
  y2: number
  width: number
  color: string
}

export type Mark = TextMark | DrawMark | SignMark | ShapeMark

// One page in the working document. This is what the grid shows and what
// export walks through; the PDFs themselves are only touched on export.
export type PageItem = {
  id: string
  sourceId: string
  pageIndex: number
  rotation: Rotation
  crop?: Crop
  marks?: Mark[]
}
