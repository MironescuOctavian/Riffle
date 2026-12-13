# riffle

Reorder, rotate, delete and merge PDF pages in the browser. Nothing is uploaded: the files are read, edited and saved on your own machine.

Drop one PDF to rearrange its pages, or several to merge them. Every page is a thumbnail you can drag around.

## Using it

- Drop files anywhere on the page, or use "Choose files". PDFs and images (JPG, PNG, WebP, GIF) are accepted; anything else is skipped and named in a message.
- An image becomes a page of its own: A4, turned to match the image, with a margin. Phone photos are straightened using their EXIF orientation, so they are not sideways.
- Drag a page to move it. With the keyboard, focus a page, press Space, use the arrow keys, press Space again.
- Click a page, or focus it and press Enter, to open it full size. The arrow keys move to the neighbouring pages and the page can be turned from there.
- To select pages, tick the box in a page's corner, or hold Ctrl, Cmd or Shift while clicking. Selected pages can be rotated or deleted from the toolbar.
- "Crop" in the full size view puts a frame over the page. Drag its edges, corners or the whole frame, or focus a handle and nudge it with the arrow keys (Shift for bigger steps). The size that is kept is shown in millimetres. "Use on all pages" applies the same cut everywhere, and each change is one undo step. The grid thumbnails and every export show the cropped page.
- "Text" and "Draw" in the full size view add marks to a page. Click where the text should go and type (Enter finishes, Shift+Enter starts a new line). Draw with the mouse, a pen or a finger. In "Select", click a mark to select it, drag it to move it, nudge it with the arrow keys, double-click text to edit it, or press Delete. Colour and size can be changed for new marks and for the selected one. A mark is one undo step, and the marks show on the thumbnails and in every export.
- "Sign" places a signature you draw once on a small pad. Click the page where it should go, then move it or change its size and colour like any other mark. It is kept in this browser (local storage, nothing is uploaded) so the next page is one click, and "Forget it" removes it. It is only a drawn image of a signature, not a digital signature that proves who signed.
- "Find" (or Ctrl/Cmd+F) searches the text of every page. It ignores case, accents (so "soseaua" finds "Șoseaua") and the amount of whitespace. Pages that match get a count and the others fade. Enter opens the first match, "Select pages" selects them all so they can be extracted, rotated or deleted, and in the full size view the matches are highlighted with Previous and Next match buttons. Pages with no text layer, such as scans, are counted and mentioned, since they cannot be searched without OCR.
- "Select" picks everything, odd or even pages, or inverts the selection.
- "Arrange" duplicates the selected pages, inserts a blank page after them, reverses the order (of the selected pages if there are two or more, otherwise of the whole document) and extracts the selected pages into a new PDF.
- `Ctrl+Z` / `Ctrl+Y` undo and redo, `Ctrl+A` selects everything, `Delete` removes the selection, `Esc` clears it.
- "Download PDF" writes the result in the order shown.
- "Split…" cuts the pages, in the order shown, into several files: one per page, a new file every N pages, or custom ranges such as `1-3, 5, 7-9`. The parts come back in a ZIP.
- "Document…" adds page numbers (position, style, start number, optionally skipping the first page), a text watermark (level or diagonal, with adjustable strength) and the file's title, author, subject and keywords. A preview shows the first page that will carry a number. The settings apply to every download, extract and split until switched off, and a dot on the button shows when something is on. Each file of a split starts counting from the first number again. When the first PDF already has a title or author they are filled in, since a rebuilt file would otherwise lose them.
- "Images…" renders pages (all of them or the selection) as PNG or JPG at 72, 150 or 300 dpi. One page is downloaded as an image, several as a ZIP.

When pages from several files are in the grid, each page shows which file it came from, with a tint per file. The page asks before you leave it while there are edits, since nothing is saved between visits.

The theme follows your system by default, and the button in the header cycles system, light and dark.

## How it works

Two libraries, because they do different jobs:

- [pdf.js](https://mozilla.github.io/pdf.js/) draws the thumbnails. A page is only rendered once it scrolls close to the viewport.
- [pdf-lib](https://pdf-lib.js.org/) builds the output file.

The app does not edit PDFs while you work. It keeps a flat list of pages (`{ sourceId, pageIndex, rotation }`) and every action reorders, rotates, duplicates or removes entries in that list. The original files are only read again when you download. This keeps edits instant and makes undo simple: history is a stack of earlier lists.

Images and blank pages are turned into one-page PDFs when they are added, so from then on they are ordinary sources and the thumbnails and the export do not need to know about them. A crop is a fraction of each edge, stored on the page entry and measured on the page as the PDF itself shows it, before our rotation, so turning a cropped page keeps the crop on the same part of the content. On export it becomes the page's crop box. The thumbnails, the full size view and the image export all draw the whole page at the right scale and offset it so that only the kept part lands on the canvas (`renderRegion` in `src/lib/pageView.ts`).

Text and drawings are marks stored on the page entry too, with positions as fractions of the page as it was, before any crop or rotation of ours (`src/lib/marks.ts`). That keeps them attached to the content when the page is turned or cropped. They are painted over the pdf.js render with the same code for the thumbnails, the viewer and the image export (`paintMarks`), and on export they are written into the page (`src/lib/marksPdf.ts`) before the crop box and rotation are applied. Search reads each page once with pdf.js (`getTextContent`) and keeps the text (`src/lib/pageText.ts`). Matching is done on a folded copy of that text, with a map back to the original so ranges point at the real letters (`src/lib/search.ts`). To highlight a match, each piece of text keeps a box in the same page-fraction frame the marks use, and a match is placed inside it by measuring the letters before it, which is close enough to sit on the word. Results are keyed by source page, so duplicates of a page share them.

A signature is a mark whose strokes are stored relative to its own box, so resizing is a single number; for painting and export it is expanded into plain strokes (`plainMarks`) and goes the same road as a drawing.

While a mark is being drawn or dragged the live state stays in the component and goes into the store when the pointer is released, so each gesture is one undo step.

Page numbers and the watermark are drawn onto the pages while the output is built, which is why the preview can be the real thing: it runs the same export on one page and renders it. Pages carrying a rotation flag turn what is drawn on them, so positions are converted from how the page looks to the page's own coordinates (`toPageSpace`, covered by tests).

Exporting as images renders each page with pdf.js onto a canvas, using the print intent, because the default display renders are paced with `requestAnimationFrame` and stall when the tab is in the background.

State lives in a small [Zustand](https://zustand.docs.pmnd.rs/) store (`src/store`). Drag and drop uses [dnd-kit](https://dndkit.com/).

## Running it

```
pnpm install
pnpm dev
```

Other scripts: `pnpm test`, `pnpm lint`, `pnpm build`.

## Not done yet

- Search needs a text layer. Scanned pages are reported but not searched, since that would need OCR

- A crop only hides the outer part of a page. It sets the page's crop box, and the content outside it is still in the file, where a PDF tool could recover it. It is for trimming, not for removing something sensitive

- Exporting and zipping run on the main thread, so a very large merge or split will freeze the page for a moment (splitting does yield between files to show progress)
- Thumbnails are lazy, but the grid is not virtualized, so documents with hundreds of pages use a lot of memory
- Password-protected PDFs are rejected with a message instead of prompting for the password
- Compression
- The watermark can only use the characters of the standard PDF fonts (Western European letters, no ă, ș or ț), because embedding a full font would add a lot of weight. The dialog says which character is the problem
- Text marks have the same limit as the watermark: standard-font characters only. The viewer says which character is the problem
- Marks are drawn into the page content, so they cannot be edited again after the PDF is downloaded and opened here as a new file
- Page numbers and the watermark are not applied to the image export
- HEIC photos and SVGs are not accepted, since browsers cannot decode them into a canvas
- Pages larger than about 8000 px at the chosen resolution are rendered smaller, to stay under the canvas limit

## Design

The colors, type and component style come from my portfolio, [octavianmironescu.com](https://octavianmironescu.com): black surfaces, one amber accent, Noto Sans with JetBrains Mono for small details, and pill-shaped outline buttons. The values live in `src/styles/tokens.css`, and the fonts are bundled rather than loaded from a CDN.

## Stack

React, TypeScript, Vite, pdf.js, pdf-lib, Zustand, dnd-kit, fflate, Vitest, with Noto Sans and JetBrains Mono.
