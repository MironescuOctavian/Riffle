# How Riffle works

## The page list

The app does not edit PDFs while you work. It keeps a flat list of pages (`{ sourceId, pageIndex, rotation, crop?, marks? }`) and every action reorders, rotates, duplicates, crops or marks entries in that list. The original files are only read again when you download. Edits are instant, and undo is a stack of earlier lists.

Images and blank pages are turned into one-page PDFs as they are added, so from then on they are ordinary sources.

State is in small Zustand stores (`src/store`). The geometry (crop, marks, layout, search) is plain functions in `src/lib` with tests, kept apart from the components.

## Drawing and writing PDFs

Two libraries do two different jobs. pdf.js draws the thumbnails and the full size view and reads the text for search. A page is only rendered once it is close to the screen. pdf-lib builds the output.

Building runs in a web worker (`src/workers/export.worker.ts`), as do zipping and turning photos into pages. The worker only connects messages to `src/lib/exportService.ts`, which knows nothing about workers, so the tests can run it directly. Each source file is sent over once, and the worker is shut down after 30 idle seconds so it does not hold a second copy of big files.

## Crop and marks

A crop is a fraction of each edge, measured on the page as the PDF shows it, so turning a cropped page keeps the crop on the same content. On export it becomes the page's crop box.

Text, drawings, shapes and signatures are stored on the page entry as fractions of the page before any crop or rotation. The same code paints them over the thumbnails, the viewer and exported images, and `src/lib/marksPdf.ts` writes them into the file.

A crop box only hides, and a black rectangle only covers. So pages with a redaction, and cropped pages when asked, are rendered at 200 dpi and replaced by that picture (`src/lib/redact.ts`). Nothing of the original page goes into the file.

## Text

Helvetica is used when it can draw the text, which adds nothing to the file. Other Latin letters, such as the Romanian ă ș ț, use a subset of Noto Sans. Anything else (Cyrillic, Arabic, Hindi, Chinese) is drawn by the browser on a canvas and embedded as a picture, since the browser already shapes those scripts correctly and no font has to be shipped.

## Search and OCR

Each page's text is read once and kept. Matching ignores case, accents and spacing, with a map back to the original so that highlights land on the right letters.

Tesseract runs in its own worker, with its engine and language files served by the app. A page that reads badly is turned and tried again, which covers sideways and upside down scans. The words are written back as invisible text using a font that has no letter shapes, only a table saying which code is which character, so any script costs next to nothing.

## Shrinking files

The weight of a large PDF is usually its pictures. `src/lib/compress.ts` scales them down and re-encodes them as JPEG, keeping the original wherever that would not be smaller. Text, vectors, transparency masks and CMYK images are left alone.

## Passwords

pdf-lib can neither read nor write encrypted files. [`@cantoo/pdf-lib`](https://github.com/cantoo-scribe/pdf-lib), a fork that can, decrypts a protected file once as it is added, and encrypts the output with AES-256 when a password is set. It is only loaded when needed.

## Autosave and offline

The page list and its files go to IndexedDB a second after each change. Files that were opened with a password are not saved, since that would leave an unprotected copy on disk.

A small service worker (`public/sw.js`) keeps the build for offline use. The list of files is written into it at build time (`offline()` in `vite.config.ts`). The OCR language files and the HEIC decoder are large, so they are only kept once used.

## Translations

One JSON file per language in `src/i18n/locales`, loaded when chosen. A test checks that each has the same keys and placeholders as `en.json`. To add a language, copy `en.json`, translate it and add a line to `LANGUAGES` in `src/i18n/index.ts`.

## Link previews

The Open Graph tags need an absolute address for the preview image. A copy hosted elsewhere should be built with `SITE_URL` set to its own.
