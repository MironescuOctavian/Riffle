import {
  PDFArray,
  PDFDocument,
  PDFName,
  decodePDFRawStream,
  degrees,
  type PDFRawStream,
} from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_OPTIONS,
  activeCount,
  numberOrigin,
  pageLabel,
  toPageSpace,
  unsupportedCharacters,
  watermarkFontSize,
  type ExportOptions,
} from './stamp'
import { applyOptions } from './stampPdf'

const options = (patch: Partial<ExportOptions>): ExportOptions => ({ ...DEFAULT_OPTIONS, ...patch })

// pdf-lib writes text as hex strings, so look for the hex of what we expect.
const hex = (text: string) =>
  [...text].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join('')

async function make(pages: number, rotations: number[] = []) {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([300, 200])
    if (rotations[i]) page.setRotation(degrees(rotations[i]))
  }
  return doc
}

// What was drawn on each page, as the text of its content streams. pdf-lib
// compresses them, so they have to be decoded after a save and reload.
async function pageContent(doc: PDFDocument): Promise<string[]> {
  const loaded = await PDFDocument.load(await doc.save())
  return loaded.getPages().map((page) => {
    const entry = loaded.context.lookup(page.node.get(PDFName.of('Contents')))
    if (!entry) return '' // a page nothing was drawn on has no content at all
    const streams =
      entry instanceof PDFArray ? entry.asArray().map((r) => loaded.context.lookup(r)) : [entry]
    return streams
      .map((s) => new TextDecoder('latin1').decode(decodePDFRawStream(s as PDFRawStream).decode()))
      .join('\n')
  })
}

// Direction the text runs, from the text matrix (its first two numbers are
// the cosine and sine of the angle).
function textAngle(content: string): number {
  const m = content.match(/(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) Tm/)
  if (!m) throw new Error('no text matrix')
  return (Math.atan2(Number(m[2]), Number(m[1])) * 180) / Math.PI
}

describe('pageLabel', () => {
  it('formats the three styles', () => {
    expect(pageLabel('n', 3, 12)).toBe('3')
    expect(pageLabel('n-of-total', 3, 12)).toBe('3 / 12')
    expect(pageLabel('page-n-of-total', 3, 12)).toBe('Page 3 of 12')
  })
})

describe('numberOrigin', () => {
  it('places the text in each corner and edge of the visible page', () => {
    // 28pt margin, 10pt text, 40pt wide label on a 300x200 page.
    expect(numberOrigin('bottom-left', 300, 200, 40)).toEqual({ x: 28, y: 28 })
    expect(numberOrigin('bottom-center', 300, 200, 40)).toEqual({ x: 130, y: 28 })
    expect(numberOrigin('bottom-right', 300, 200, 40)).toEqual({ x: 232, y: 28 })
    expect(numberOrigin('top-left', 300, 200, 40).x).toBe(28)
    expect(numberOrigin('top-left', 300, 200, 40).y).toBeCloseTo(200 - 28 - 7.2)
  })
})

describe('toPageSpace', () => {
  const box = { x: 10, y: 20, width: 300, height: 200 }

  // The opposite direction: where a point of the page ends up on screen.
  function toScreen(rotation: number, p: { x: number; y: number }) {
    const x = p.x - box.x
    const y = p.y - box.y
    if (rotation === 90) return { x: y, y: box.width - x }
    if (rotation === 180) return { x: box.width - x, y: box.height - y }
    if (rotation === 270) return { x: box.height - y, y: x }
    return { x, y }
  }

  it.each([0, 90, 180, 270])('puts a point back where it was asked for at rotation %i', (turn) => {
    const wide = turn % 180 === 0
    const spot = { x: 37, y: wide ? 61 : 83 }
    const there = toPageSpace(box, turn, spot, 0)
    const back = toScreen(turn, there)
    expect(back.x).toBeCloseTo(spot.x)
    expect(back.y).toBeCloseTo(spot.y)
  })

  it('turns the text with the page so it reads upright', () => {
    expect(toPageSpace(box, 0, { x: 0, y: 0 }, 0).angle).toBe(0)
    expect(toPageSpace(box, 90, { x: 0, y: 0 }, 0).angle).toBe(90)
    expect(toPageSpace(box, 180, { x: 0, y: 0 }, 45).angle).toBe(225)
    expect(toPageSpace(box, 270, { x: 0, y: 0 }, 0).angle).toBe(270)
  })

  it('maps the bottom left of a page turned a quarter to the bottom right of the page itself', () => {
    const spot = toPageSpace(box, 90, { x: 0, y: 0 }, 0)
    expect(spot.x).toBe(box.x + box.width)
    expect(spot.y).toBe(box.y)
  })
})

describe('watermarkFontSize', () => {
  it('fits level text to most of the page width', () => {
    // Text 400 wide at size 100 on a 600 wide page: 0.85 * 600 / 400 * 100
    expect(watermarkFontSize(400, 600, 800, 0)).toBeCloseTo(127.5)
  })

  it('keeps turned text inside the page', () => {
    for (const [width, height] of [
      [600, 800],
      [800, 600],
    ]) {
      const size = watermarkFontSize(400, width, height, 45)
      const length = (400 * size) / 100
      const rise = size * 0.72
      const c = Math.SQRT1_2
      // Bounding box of the text once it is turned 45 degrees.
      expect(length * c + rise * c).toBeLessThanOrEqual(0.85 * width + 1e-6)
      expect(length * c + rise * c).toBeLessThanOrEqual(0.85 * height + 1e-6)
    }
  })

  it('stays within sensible limits', () => {
    expect(watermarkFontSize(1, 600, 800, 0)).toBe(200)
    expect(watermarkFontSize(100000, 600, 800, 0)).toBe(8)
  })
})

describe('unsupportedCharacters', () => {
  it('accepts plain text, Latin-1 accents and the Windows punctuation', () => {
    expect(unsupportedCharacters('Confidential 2026 – draft “v2” é ü â î €')).toEqual([])
  })

  it('accepts Romanian and other Latin alphabets, which Noto Sans covers', () => {
    expect(unsupportedCharacters('Confidențial ț ă ș Șoseaua Łódź Ünlü')).toEqual([])
  })

  it('names what cannot be drawn, once each', () => {
    expect(unsupportedCharacters('Привет Привет 你好 ✓')).toEqual(['П', 'р', 'и', 'в', 'е', 'т', '你', '好', '✓'])
  })
})

describe('activeCount', () => {
  it('counts the features that will change the file', () => {
    expect(activeCount(DEFAULT_OPTIONS)).toBe(0)
    expect(
      activeCount(
        options({
          numbers: { ...DEFAULT_OPTIONS.numbers, enabled: true },
          watermark: { ...DEFAULT_OPTIONS.watermark, enabled: true, text: '  ' },
          properties: { ...DEFAULT_OPTIONS.properties, title: 'Report' },
        }),
      ),
    ).toBe(2) // an empty watermark does nothing
  })
})

describe('applyOptions', () => {
  it('numbers every page by position', async () => {
    const doc = await make(3)
    await applyOptions(
      doc,
      options({ numbers: { ...DEFAULT_OPTIONS.numbers, enabled: true, format: 'page-n-of-total' } }),
    )
    const pages = await pageContent(doc)
    ;['Page 1 of 3', 'Page 2 of 3', 'Page 3 of 3'].forEach((label, i) => {
      expect(pages[i]).toContain(hex(label))
    })
  })

  it('starts counting from the chosen number', async () => {
    const doc = await make(2)
    await applyOptions(
      doc,
      options({ numbers: { ...DEFAULT_OPTIONS.numbers, enabled: true, start: 5, format: 'n-of-total' } }),
    )
    const pages = await pageContent(doc)
    expect(pages[0]).toContain(hex('5 / 6'))
    expect(pages[1]).toContain(hex('6 / 6'))
  })

  it('can leave the first page without a number but keeps counting', async () => {
    const doc = await make(3)
    await applyOptions(
      doc,
      options({ numbers: { ...DEFAULT_OPTIONS.numbers, enabled: true, skipFirst: true, format: 'page-n-of-total' } }),
    )
    const pages = await pageContent(doc)
    expect(pages[0]).not.toContain('Tj')
    expect(pages[1]).toContain(hex('Page 2 of 3'))
    expect(pages[2]).toContain(hex('Page 3 of 3'))
  })

  it('numbers one page of a larger document correctly', async () => {
    const doc = await make(1)
    await applyOptions(
      doc,
      options({ numbers: { ...DEFAULT_OPTIONS.numbers, enabled: true, format: 'n-of-total' } }),
      { first: 6, total: 10 },
    )
    expect((await pageContent(doc))[0]).toContain(hex('7 / 10'))
  })

  it('draws the watermark on every page', async () => {
    const doc = await make(2)
    await applyOptions(
      doc,
      options({ watermark: { ...DEFAULT_OPTIONS.watermark, enabled: true, text: ' DRAFT ' } }),
    )
    const pages = await pageContent(doc)
    expect(pages).toHaveLength(2)
    for (const page of pages) expect(page).toContain(hex('DRAFT'))
  })

  it('turns the watermark diagonally, or leaves it level', async () => {
    const diagonal = await make(1)
    await applyOptions(
      diagonal,
      options({ watermark: { ...DEFAULT_OPTIONS.watermark, enabled: true, text: 'X', diagonal: true } }),
    )
    expect(textAngle((await pageContent(diagonal))[0])).toBeCloseTo(45)

    const level = await make(1)
    await applyOptions(
      level,
      options({ watermark: { ...DEFAULT_OPTIONS.watermark, enabled: true, text: 'X', diagonal: false } }),
    )
    expect(textAngle((await pageContent(level))[0])).toBeCloseTo(0)
  })

  it('draws on pages that are turned so the text still reads upright', async () => {
    const doc = await make(4, [0, 90, 180, 270])
    await applyOptions(
      doc,
      options({ numbers: { ...DEFAULT_OPTIONS.numbers, enabled: true } }),
    )
    // Text on a page turned clockwise has to run counter-clockwise on the
    // page itself, which is what a rotation by the same angle gives.
    const angles = (await pageContent(doc)).map(textAngle)
    expect(angles[0]).toBeCloseTo(0)
    expect(angles[1]).toBeCloseTo(90)
    expect(Math.abs(angles[2])).toBeCloseTo(180)
    expect(angles[3]).toBeCloseTo(-90)
  })

  it('refuses text the font cannot draw instead of writing garbage', async () => {
    const doc = await make(1)
    await expect(
      applyOptions(
        doc,
        options({ watermark: { ...DEFAULT_OPTIONS.watermark, enabled: true, text: 'Подпись' } }),
      ),
    ).rejects.toThrow('П')
  })

  it('writes the properties, ignoring blank ones', async () => {
    const doc = await make(1)
    await applyOptions(
      doc,
      options({
        properties: { title: ' Annual report ', author: 'Octavian', subject: '', keywords: 'a, b,, c ' },
      }),
    )
    const saved = await PDFDocument.load(await doc.save())
    expect(saved.getTitle()).toBe('Annual report')
    expect(saved.getAuthor()).toBe('Octavian')
    expect(saved.getSubject()).toBeUndefined()
    expect(saved.getKeywords()).toBe('a b c')
  })

  it('does nothing when nothing is switched on', async () => {
    const doc = await make(2)
    await applyOptions(doc, DEFAULT_OPTIONS)
    expect((await pageContent(doc)).every((c) => !c.includes('Tj'))).toBe(true)
  })
})
