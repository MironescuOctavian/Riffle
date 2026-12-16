# Riffle

[![CI](https://github.com/MironescuOctavian/Riffle/actions/workflows/ci.yml/badge.svg)](https://github.com/MironescuOctavian/Riffle/actions/workflows/ci.yml)

A PDF editor that runs entirely in your browser. There is no server: your files are opened, changed and saved on your own machine.

**[Open Riffle](https://riffle.omironescu.workers.dev)**

![The start page](docs/home.jpg)

![Finding a word across the pages](docs/search.jpg)

![A page open full size, with a redaction, a signature and the search matches](docs/viewer.jpg)

## Features

- Merge, split, reorder, rotate, duplicate and delete pages, with undo
- Turn photos and drawings into pages (JPG, PNG, WebP, HEIC, SVG, GIF)
- Add text, drawings, highlights, shapes and a signature
- Redact, so that what is under the box is removed from the file and not just covered
- Crop, and optionally remove what was cut off
- Search all pages at once, and make scans searchable with OCR in ten languages
- Add page numbers, a watermark and file details
- Make large files smaller, or protect them with a password
- Export pages as PNG or JPG

It also opens password protected PDFs, keeps your work if the tab closes, works offline once loaded and is translated into ten languages, including right-to-left Arabic.

## Running it locally

You need Node 22 or newer and pnpm.

```
pnpm install
pnpm dev
```

`pnpm test` runs the unit tests and `pnpm lint` the linter. `pnpm build` makes the production build.

The end to end tests drive the built app in Chromium:

```
pnpm exec playwright install chromium
pnpm e2e
```

## Built with

React, TypeScript and Vite. [pdf.js](https://mozilla.github.io/pdf.js/) draws the pages, [pdf-lib](https://pdf-lib.js.org/) writes them, [Tesseract.js](https://tesseract.projectnaptha.com/) reads scans and [heic-to](https://github.com/hoppergee/heic-to) (LGPL-3.0) decodes iPhone photos. State is in Zustand, drag and drop is dnd-kit.

How the pieces fit together is described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

Made by [Octavian Mironescu](https://octavianmironescu.com). Released under the [MIT license](LICENSE).
