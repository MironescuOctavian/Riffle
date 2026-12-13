export type Rotation = 0 | 90 | 180 | 270

export type Source = {
  id: string
  name: string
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
