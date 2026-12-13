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
}

// One page in the working document. This is what the grid shows and what
// export walks through; the PDFs themselves are only touched on export.
export type PageItem = {
  id: string
  sourceId: string
  pageIndex: number
  rotation: Rotation
}
