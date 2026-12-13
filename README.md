# riffle

Reorder, rotate, delete and merge PDF pages in the browser. Nothing is uploaded: the files are read, edited and saved on your own machine.

Drop one PDF to rearrange its pages, or several to merge them. Every page is a thumbnail you can drag around.

## Using it

- Drop files anywhere on the page, or use "Choose PDFs". Anything that is not a PDF is skipped and named in a message.
- Drag a page to move it. With the keyboard, focus a page, press Space, use the arrow keys, press Space again.
- Click a page to select it. Selected pages can be rotated or deleted from the toolbar.
- `Ctrl+Z` / `Ctrl+Y` undo and redo, `Ctrl+A` selects everything, `Delete` removes the selection, `Esc` clears it.
- "Download PDF" writes the result in the order shown.
- "Split…" cuts the pages, in the order shown, into several files: one per page, a new file every N pages, or custom ranges such as `1-3, 5, 7-9`. The parts come back in a ZIP.

When pages from several files are in the grid, each page shows which file it came from, with a tint per file. The page asks before you leave it while there are edits, since nothing is saved between visits.

The theme follows your system by default, and the button in the header cycles system, light and dark.

## How it works

Two libraries, because they do different jobs:

- [pdf.js](https://mozilla.github.io/pdf.js/) draws the thumbnails. A page is only rendered once it scrolls close to the viewport.
- [pdf-lib](https://pdf-lib.js.org/) builds the output file.

The app does not edit PDFs while you work. It keeps a flat list of pages (`{ sourceId, pageIndex, rotation }`) and every action reorders, rotates or removes entries in that list. The original files are only read again when you download. This keeps edits instant and makes undo simple: history is a stack of earlier lists.

State lives in a small [Zustand](https://zustand.docs.pmnd.rs/) store (`src/store`). Drag and drop uses [dnd-kit](https://dndkit.com/).

## Running it

```
pnpm install
pnpm dev
```

Other scripts: `pnpm test`, `pnpm lint`, `pnpm build`.

## Not done yet

- Exporting and zipping run on the main thread, so a very large merge or split will freeze the page for a moment (splitting does yield between files to show progress)
- Thumbnails are lazy, but the grid is not virtualized, so documents with hundreds of pages use a lot of memory
- Password-protected PDFs are rejected with a message instead of prompting for the password
- Compression

## Design

The colors, type and component style come from my portfolio, [octavianmironescu.com](https://octavianmironescu.com): black surfaces, one amber accent, Noto Sans with JetBrains Mono for small details, and pill-shaped outline buttons. The values live in `src/styles/tokens.css`, and the fonts are bundled rather than loaded from a CDN.

## Stack

React, TypeScript, Vite, pdf.js, pdf-lib, Zustand, dnd-kit, fflate, Vitest, with Noto Sans and JetBrains Mono.
