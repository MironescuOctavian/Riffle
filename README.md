# Riffle

**Live:** https://riffle.omironescu.workers.dev

A PDF toolkit that runs in the browser. Rearrange, merge and split pages, crop them, write, draw, highlight and redact them, sign them and search their text. Nothing is uploaded: the files are read, edited and saved on your own machine.

![The start page](docs/home.jpg)

![Finding a word across the pages](docs/search.jpg)

![A page open full size, with a redaction, a signature and the search matches](docs/viewer.jpg)

## Using it

### The pages

- Drop files anywhere on the page, or use "Choose files". PDFs and images (JPG, PNG, WebP, GIF) are accepted; anything else is skipped and named in a message.
- A PDF with a password asks for it in a small dialog, with a wrong-password message and a "Skip this file" button when several are dropped together. The password stays in the tab. Files that only restrict printing or copying open without asking. Either way the pages you download come out unprotected.
- An image becomes a page of its own: A4, turned to match the image, with a margin. Phone photos are straightened using their EXIF orientation, so they are not sideways.
- Drag a page to move it. With the keyboard, focus a page, press Space, use the arrow keys, press Space again.
- To select pages, tick the box in a page's corner, or hold Ctrl, Cmd or Shift while clicking. Selected pages can be rotated or deleted from the toolbar.
- "Select" picks everything, odd or even pages, or inverts the selection.
- "Arrange" duplicates the selected pages, inserts a blank page after them, reverses the order (of the selected pages if there are two or more, otherwise of the whole document) and extracts the selected pages into a new PDF.
- `Ctrl+Z` / `Ctrl+Y` undo and redo, `Ctrl+A` selects everything, `Delete` removes the selection, `Esc` clears it.
- When pages from several files are in the grid, each page shows which file it came from, with a tint per file. Your work is kept in this browser as you go (see Autosave below), and if that is turned off the page asks before you leave it while there are edits.

### Languages

The interface comes in ten languages: English, Chinese, Hindi, Spanish, Arabic, French, Portuguese, Russian, German and Romanian. The first visit follows the browser's language, and the globe menu in the header changes it and remembers the choice in local storage. Arabic switches the whole page to right-to-left. The PDF tools themselves are the same in every language, only the words around them change.

### Offline

After the first visit the app works without a connection, and browsers that support it offer to install it like an app (`public/manifest.webmanifest`). A small service worker (`public/sw.js`) keeps every file of the build when it installs, answers from that copy, and still fetches the page itself from the network first so a new release shows up at once. The list of files and a build id are written into the worker by the build (`offline()` in `vite.config.ts`), so an update replaces the old copy. The text recogniser's language files are the exception, since they are several megabytes: they are kept the first time OCR is used. The service worker only runs in the built app, and an e2e test reloads it offline and opens a PDF.

### Autosave

The page list and the files it uses are saved to the browser's IndexedDB a second after each change, so a refresh or a crash does not lose the work. The next visit offers "Restore" or "Discard" at the top, with how many pages and files and when they were saved. It stays on the device like everything else, and the Autosave link in the footer turns it off and deletes what was kept. Files you opened with a password are not saved, since that would leave an unprotected copy on the disk, and neither is the undo history.

### Find

"Find" (or Ctrl/Cmd+F) searches the text of every page. It ignores case, accents (so "soseaua" finds "Șoseaua") and the amount of whitespace. Pages that match get a count and the others fade. Enter opens the first match, "Select pages" selects them all so they can be extracted, rotated or deleted. Pages with no text layer, such as scans, are counted and mentioned. Arrange > "Make scans searchable (OCR)" gives them one.

### Scans (OCR)

Arrange > "Make scans searchable (OCR)…" finds the pages that have no text, reads them in English, Romanian or both, and adds the words to the file as an invisible layer. The pages look the same, but Find works on them and the text can be copied. It takes a few seconds a page. Everything runs on the device, the reader and its language files come with the app and nothing is fetched from elsewhere. Reading can be stopped, and pages already done are kept.

### The full size view

Click a page, or focus it and press Enter, to open it full size. The arrow keys move to the neighbouring pages and the page can be turned from there. The matches of a search are highlighted, with Previous and Next match buttons. The tools along the top:

- **Select**: click a mark to select it, drag it to move it, nudge it with the arrow keys, double-click text to edit it, or press Delete. Colour and size can be changed for the selected mark.
- **Text**: click where the text should go and type. Enter finishes, Shift+Enter starts a new line.
- **Draw**: draw with the mouse, a pen or a finger.
- **Highlight, Box, Arrow**: drag over the page. A highlight is a see-through fill (it has its own lighter colours), a box is an outline and an arrow points at where you let go. A box is picked up by its outline, so whatever is inside it can still be clicked, and any of them can be moved, recoloured or deleted afterwards.
- **Sign**: place a signature you draw once on a small pad. It is kept in this browser (local storage, nothing is uploaded) so the next page is one click, and "Forget it" removes it. It is only a drawn image of a signature, not a digital signature that proves who signed.
- **Redact**: drag a solid black box over what has to go. Unlike a plain box, it really removes the content: when you download, every page with a redaction is drawn to a picture (200 dpi) with the box burned in, so the text and images under it are not in the file at all. The rest of the pages keep their text. The cost is that a redacted page can no longer be searched or selected.
- **Crop**: a frame over the page. Drag its edges, corners or the whole frame, or focus a handle and nudge it with the arrow keys (Shift for bigger steps). The size that is kept is shown in millimetres. "Use on all pages" applies the same cut everywhere.

Every change is one undo step. The grid thumbnails and every export show the cropped page with its marks.

### Saving

- "Download PDF" writes the result in the order shown.
- "Split…" cuts the pages, in the order shown, into several files: one per page, a new file every N pages, or custom ranges such as `1-3, 5, 7-9`. The parts come back in a ZIP.
- "Document…" adds page numbers (position, style, start number, optionally skipping the first page), a text watermark (level or diagonal, with adjustable strength) and the file's title, author, subject and keywords. A preview shows the first page that will carry a number. The settings apply to every download, extract and split until switched off, and a dot on the button shows when something is on. Each file of a split starts counting from the first number again. When the first PDF already has a title or author they are filled in, since a rebuilt file would otherwise lose them.
- "Images…" renders pages (all of them or the selection) as PNG or JPG at 72, 150 or 300 dpi. One page is downloaded as an image, several as a ZIP.

The theme follows your system by default, and the button in the header cycles system, light and dark.

## How it works

Two libraries, because they do different jobs:

- [pdf.js](https://mozilla.github.io/pdf.js/) draws the thumbnails and the full size view, and reads the text for search. A page is only rendered once it scrolls close to the viewport.
- [pdf-lib](https://pdf-lib.js.org/) builds the output file.

### The page list

The app does not edit PDFs while you work. It keeps a flat list of pages (`{ sourceId, pageIndex, rotation, crop?, marks? }`) and every action reorders, rotates, duplicates, crops or marks entries in that list. The original files are only read again when you download. This keeps edits instant and makes undo simple: history is a stack of earlier lists.

Images and blank pages are turned into one-page PDFs when they are added, so from then on they are ordinary sources and nothing else needs to know about them.

### Crop

A crop is a fraction of each edge, measured on the page as the PDF itself shows it, before our rotation, so turning a cropped page keeps the crop on the same part of the content. On export it becomes the page's crop box. The thumbnails, the full size view and the image export all draw the whole page at the right scale and offset it so that only the kept part lands on the canvas (`renderRegion` in `src/lib/pageView.ts`).

### Marks

Text, drawings, shapes and signatures are marks stored on the page entry, with positions as fractions of the page as it was, before any crop or rotation of ours (`src/lib/marks.ts`). That keeps them attached to the content when the page is turned or cropped. They are painted over the pdf.js render with the same code for the thumbnails, the viewer and the image export (`paintMarks`), and on export they are written into the page (`src/lib/marksPdf.ts`) before the crop box and rotation are applied.

A signature is a mark whose strokes are stored relative to its own box, so resizing is a single number. For painting and export it is expanded into plain strokes (`plainMarks`) and goes the same road as a drawing.

While a mark is being drawn or dragged the live state stays in the component and goes into the store when the pointer is released, so each gesture is one undo step.

### Search

Each page's text is read once with pdf.js (`getTextContent`) and kept (`src/lib/pageText.ts`). Matching is done on a folded copy of that text, with a map back to the original so ranges point at the real letters (`src/lib/search.ts`). To highlight a match, each piece of text keeps a box in the same page-fraction frame the marks use, and a match is placed inside it by measuring the letters before it, which is close enough to sit on the word. Results are keyed by source page, so duplicates of a page share them.

### OCR internals

Tesseract (`tesseract.js`, LSTM only) runs in its own worker. A page is drawn to a canvas at 200 dpi and the words come back with boxes, which are turned into fractions of the displayed page (`src/lib/ocr.ts`). `src/lib/ocrLayer.ts` writes each word with pdf-lib as text with zero opacity, mapped through the page's crop box and rotation, using the same fonts as text marks so Romanian letters work. The result replaces the file's bytes in the store (`replaceSourceBytes`), pdf.js reopens it, and search, export and autosave all pick it up without knowing about OCR, since they only see a PDF that has text. The two language files are small `best_int` models, served from `/ocr/` by a Vite plugin in `vite.config.ts` so the engine never goes to a CDN.

### Translations

[i18next](https://www.i18next.com/) with react-i18next and the browser language detector. English is bundled, since it is also the fallback; each other language is one JSON file in `src/i18n/locales` that is only fetched when it is chosen. Code outside React (split errors, the "5 minutes ago" text, file problems) calls `i18n.t` directly. Counts are written as "Pages: 3" and not as sentences, so no language needs plural forms. A test checks that every file has exactly the keys of `en.json` and keeps its `{{placeholders}}` and tags. To add a language, copy `en.json`, translate it and add one line to `LANGUAGES` in `src/i18n/index.ts`. The translations were machine written and a native speaker should read them over.

### Autosave internals

`src/lib/autosave.ts` subscribes to the page store and writes through `src/lib/sessionDb.ts`, a thin wrapper over IndexedDB. The page list is one small record and each source file is its own record, written once and removed when no page uses it, so a rotation rewrites a few kilobytes and not the PDFs. Writes are debounced and also flushed when the tab is hidden. An earlier session is never overwritten before it has been restored or discarded (the store has a `waiting` state for that), and the tests run the real database code against `fake-indexeddb`.

### The export worker

Building a PDF is CPU work, so it runs in a web worker (`src/workers/export.worker.ts`) and the page stays responsive. The worker holds no logic of its own: `src/lib/exportService.ts` answers requests and knows nothing about workers, `src/lib/exportClient.ts` is what the toolbar and dialogs call, and `src/lib/exportProtocol.ts` lists the messages. Each source file is copied over once and the worker keeps it for later exports (the preview in the Document dialog asks for a new page on every keystroke), then lets go after 30 idle seconds so it does not hold a second copy of big files. Finished files are transferred back rather than copied. Where workers do not exist the same service runs on the main thread, and the tests use that to exercise the client and the service together. A 900 page merge builds in about 0.6 s with the longest block on the page at about 20 ms.

### Protected PDFs

pdf.js can open a protected file once it has the password, but pdf-lib, which writes the output, cannot read one at all. So a protected file is decrypted once, when it is added: pdf.js checks the password (it reports a wrong one reliably) and reads the title and author, and [`@cantoo/pdf-lib`](https://github.com/cantoo-scribe/pdf-lib), a fork of pdf-lib that can decrypt, copies the pages into a clean document. From then on it is an ordinary source. The fork is a separate chunk that is only fetched when a protected file turns up, and the regular pdf-lib still does all the exporting. A file is spotted by looking for `/Encrypt` in the first and last stretch of its bytes (`src/lib/encrypted.ts`), which is cheap for large files.

### Fonts

Text is drawn with the standard Helvetica whenever it can be, which adds nothing to the file. Text with letters outside Windows-1252, such as the Romanian ă ș ț, is drawn with Noto Sans instead, embedded as a subset so only the letters used are stored (`src/lib/pdfFonts.ts`). Noto Sans comes as a Latin file and a Latin Extended file per weight, so a string is cut into runs and each run is drawn with the file that has its letters. The four font files and fontkit are only fetched when a PDF actually needs them. `src/lib/fontCoverage.ts` lists which code points the files cover so the editor can warn about the rest as you type, and a test checks that table against the font files.

### Page numbers and watermark

They are drawn onto the pages while the output is built, which is why the preview can be the real thing: it runs the same export on one page and renders it. Pages carrying a rotation flag turn what is drawn on them, so positions are converted from how the page looks to the page's own coordinates (`toPageSpace`, covered by tests).

### Images

Exporting as images renders each page with pdf.js onto a canvas, using the print intent, because the default display renders are paced with `requestAnimationFrame` and stall when the tab is in the background.

State lives in a small [Zustand](https://zustand.docs.pmnd.rs/) store (`src/store`). Drag and drop uses [dnd-kit](https://dndkit.com/). The geometry (crop, marks, layout, search) is plain functions in `src/lib` with tests, kept apart from the components so it can be checked without a browser.

## Running it

```
pnpm install
pnpm dev
```

Other scripts: `pnpm test` (unit tests), `pnpm lint`, `pnpm build` and `pnpm e2e`. The e2e script builds the app and drives it in Chromium with Playwright (`e2e/`): opening and merging files, deleting and undoing, rotating, moving a page by keyboard, search, redaction, restoring after a reload and OCR. The first time, run `pnpm exec playwright install chromium`. All four run on every push (`.github/workflows/ci.yml`).

## Not done yet

- OCR is only as good as the scan. Handwriting, very low resolution and unusual layouts read badly, and languages other than English and Romanian are not bundled. Text of a scan that is turned by a quarter is read the wrong way up
- A crop only hides the outer part of a page. It sets the page's crop box, and the content outside it is still in the file, where a PDF tool could recover it. It is for trimming, not for removing something sensitive
- Building PDFs runs in a worker, but zipping, exporting pages as images and turning photos into pages still run on the main thread, so a very large ZIP can pause the page briefly
- The grid keeps a canvas only for the pages near the screen, but every page is still an element in it, so a document of several thousand pages is slow to drag around in
- A protected PDF is opened once and saved without its password, so the downloaded file is not protected. There is no option to protect the output
- Compression
- The watermark and text marks cover the Latin alphabets (Romanian, Polish, Czech, Turkish, Vietnamese and so on) but not Greek, Arabic, Hindi or CJK (the interface itself is translated, but text drawn into a PDF is not). The dialog and the viewer say which character is the problem
- Marks are drawn into the page content, so they cannot be edited again after the PDF is downloaded and opened here as a new file
- Page numbers and the watermark are not applied to the image export
- HEIC photos and SVGs are not accepted, since browsers cannot decode them into a canvas
- Pages larger than about 8000 px at the chosen resolution are rendered smaller, to stay under the canvas limit

## Design

The start page has a hero that works a sample page in a loop (a match is highlighted, a line is redacted, a signature is drawn, the file is saved), a three step strip, the feature cards, a keyboard shortcuts section and the privacy facts. The demo is plain CSS keyframes and stands still when the system asks for reduced motion. Link previews use `public/og.png`; to get an absolute image address in the tags, build with `SITE_URL` set, for example `SITE_URL=https://example.com pnpm build`.

The faded sheets of paper behind the page are in `src/components/Backdrop.tsx`.

The colors, type and component style come from my portfolio, [octavianmironescu.com](https://octavianmironescu.com): black surfaces, one amber accent, Noto Sans with JetBrains Mono for small details, and pill-shaped outline buttons. The values live in `src/styles/tokens.css`, and the fonts are bundled rather than loaded from a CDN.

## Stack

React, TypeScript, Vite, pdf.js, pdf-lib, tesseract.js, i18next, Zustand, dnd-kit, fflate, Vitest, with Noto Sans and JetBrains Mono.
