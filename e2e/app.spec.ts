import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { PDFDocument } from 'pdf-lib'
import { heic, makePdf, svg } from './files.ts'

type Upload = Awaited<ReturnType<typeof makePdf>>

async function open(page: Page, ...files: Upload[]) {
  await page.goto('/')
  await page.locator('input[type=file]').first().setInputFiles(files)
  await expect(page.locator('.grid-item').first()).toBeVisible()
}

async function download(page: Page) {
  const [saved] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ])
  return readFileSync((await saved.path())!)
}

test('opens a PDF and shows its pages', async ({ page }) => {
  await open(page, await makePdf(['one', 'two', 'three']))
  await expect(page.locator('.grid-item')).toHaveCount(3)
  await expect(page.getByText('Pages: 3')).toBeVisible()
})

test('merges two files into one download', async ({ page }) => {
  await open(page, await makePdf(['a1', 'a2'], 'a.pdf'), await makePdf(['b1'], 'b.pdf'))
  await expect(page.locator('.grid-item')).toHaveCount(3)
  const out = await PDFDocument.load(await download(page))
  expect(out.getPageCount()).toBe(3)
})

test('deletes a page, then brings it back with undo', async ({ page }) => {
  await open(page, await makePdf(['one', 'two', 'three']))
  await page.getByRole('button', { name: 'Delete page 2' }).click({ force: true })
  await expect(page.locator('.grid-item')).toHaveCount(2)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.grid-item')).toHaveCount(3)
})

test('rotating a page is in the download', async ({ page }) => {
  await open(page, await makePdf(['one']))
  await page.getByRole('button', { name: 'Rotate page 1 right' }).click({ force: true })
  const out = await PDFDocument.load(await download(page))
  expect(out.getPage(0).getRotation().angle).toBe(90)
})

test('moves a page with the keyboard', async ({ page }) => {
  await open(page, await makePdf(['one', 'two']))
  await page.locator('.grid-item').first().focus()
  await page.keyboard.press('Space')
  // Dragging by keyboard moves in steps that the page measures between keys.
  await page.waitForTimeout(200)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(200)
  await page.keyboard.press('Space')
  await page.waitForTimeout(200)

  // The page that said "one" is now second, so searching for "one" marks
  // the second item and not the first.
  await page.getByRole('button', { name: 'Find', exact: true }).click()
  await page.getByLabel('Find text in the pages').fill('one')
  await expect(page.locator('.grid-item.is-match')).toHaveCount(1)
  await expect(page.locator('.grid-item').nth(1)).toHaveClass(/is-match/)
})

test('finds the pages that have the text', async ({ page }) => {
  await open(page, await makePdf(['apples here', 'pears here', 'apples again']))
  await page.getByRole('button', { name: 'Find', exact: true }).click()
  await page.getByLabel('Find text in the pages').fill('apples')
  await expect(page.locator('.grid-item.is-match')).toHaveCount(2)
  await expect(page.locator('.grid-item.is-miss')).toHaveCount(1)
})

test('a redacted page loses its text in the download', async ({ page }) => {
  await open(page, await makePdf(['SECRET 1234']))
  await page.locator('.grid-item').first().click()
  await page.getByRole('button', { name: 'Redact' }).click()

  const sheet = page.getByRole('img', { name: 'Page 1' })
  await expect(sheet).toBeVisible()
  const box = (await sheet.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.08, box.y + box.height * 0.35)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.58, { steps: 6 })
  await page.mouse.up()

  await page.getByRole('button', { name: 'Close' }).click()
  const bytes = await download(page)
  const raw = bytes.toString('latin1')
  expect(raw).not.toContain('SECRET')
  expect(raw).not.toContain('Helvetica')
  expect(raw).toContain('/Subtype /Image')
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1)
})

test('offers to bring the work back after a reload', async ({ page }) => {
  await open(page, await makePdf(['one', 'two']))
  // Autosave waits a second after the last change.
  await page.waitForTimeout(1600)
  await page.reload()
  await expect(page.getByText('Pick up where you left off?')).toBeVisible()
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect(page.locator('.grid-item')).toHaveCount(2)
})

for (const [name, turn] of [
  ['reads a scanned page and makes it searchable', 0],
  ['reads a scan that lies on its side', 90],
  ['reads a scan that is upside down', 180],
] as const) {
  test(name, async ({ page }) => {
    test.setTimeout(120_000)
    await page.goto('/')
    // A picture of text: nothing in the file to search until it is read.
    const png = await page.evaluate(async (turn) => {
      const canvas = document.createElement('canvas')
      canvas.width = turn % 180 === 0 ? 1200 : 500
      canvas.height = turn % 180 === 0 ? 500 : 1200
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.rotate((turn * Math.PI) / 180)
      ctx.translate(-600, -250)
      ctx.fillStyle = '#000'
      ctx.font = '64px Arial'
      ctx.fillText('Invoice number 48213', 80, 200)
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'))
      return Array.from(new Uint8Array(await blob.arrayBuffer()))
    }, turn)
    await page.locator('input[type=file]').first().setInputFiles({
      name: 'scan.png',
      mimeType: 'image/png',
      buffer: Buffer.from(png),
    })
    await expect(page.locator('.grid-item')).toHaveCount(1)

    await page.getByText('Arrange').click()
    await page.getByRole('button', { name: /Make scans searchable/ }).click()
    await expect(page.getByText('Pages with no text: 1')).toBeVisible()
    await page.getByRole('button', { name: 'Read pages' }).click()
    await expect(page.getByText('Pages that are now searchable: 1.')).toBeVisible({ timeout: 90_000 })
    await page.getByRole('button', { name: 'Close' }).click()

    await page.getByRole('button', { name: 'Find', exact: true }).click()
    await page.getByLabel('Find text in the pages').fill('invoice')
    await expect(page.locator('.grid-item.is-match')).toHaveCount(1)
  })
}

test('still opens a PDF with the network gone', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  // The build's files are kept when the worker installs.
  await page.waitForTimeout(500)
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.locator('input[type=file]').first().setInputFiles(await makePdf(['one', 'two']))
  await expect(page.locator('.grid-item')).toHaveCount(2)
})

test('turns a drawing and an iPhone photo into pages', async ({ page }) => {
  await open(page, svg, heic)
  await expect(page.locator('.grid-item')).toHaveCount(2)
  const out = await PDFDocument.load(await download(page))
  // Both are wider than they are tall, so both pages are landscape.
  for (const sheet of out.getPages()) expect(sheet.getWidth()).toBeGreaterThan(sheet.getHeight())
})

test('writes page numbers into exported images', async ({ page }) => {
  await open(page, await makePdf(['one']))
  const image = async () => {
    await page.getByRole('button', { name: 'Images…' }).click()
    const [saved] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download image' }).click(),
    ])
    return readFileSync((await saved.path())!)
  }
  const plain = await image()

  await page.getByRole('button', { name: 'Document…' }).click()
  await page.getByLabel('Number the pages').check()
  await page.getByRole('button', { name: 'Apply' }).click()
  expect((await image()).equals(plain)).toBe(false)
})

test('protects the download with a password that then opens it', async ({ page }) => {
  await open(page, await makePdf(['secret']))
  await page.getByRole('button', { name: 'Document…' }).click()
  await page.getByLabel('Password to open the file').fill('parolă-test')
  await page.getByRole('button', { name: 'Apply' }).click()
  const saved = await download(page)

  await page.goto('/')
  const locked = { name: 'locked.pdf', mimeType: 'application/pdf', buffer: saved }
  await page.locator('input[type=file]').first().setInputFiles(locked)
  await page.getByLabel('Password', { exact: true }).fill('parolă-test')
  await page.keyboard.press('Enter')
  await expect(page.locator('.grid-item')).toHaveCount(1)
})

test('makes a file of photos smaller when asked', async ({ page }) => {
  await page.goto('/')
  // A large noisy picture, drawn here, as a stand-in for a camera photo.
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 3000
    canvas.height = 2000
    const context = canvas.getContext('2d')!
    for (let x = 0; x < 3000; x += 6) {
      for (let y = 0; y < 2000; y += 6) {
        context.fillStyle = `hsl(${(x * 7 + y * 13) % 360} 60% 50%)`
        context.fillRect(x, y, 6, 6)
      }
    }
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1]
  })
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(photo, 'base64'),
  })
  await expect(page.locator('.grid-item')).toHaveCount(1)
  const before = await download(page)

  await page.getByRole('button', { name: 'Document…' }).click()
  await page.getByLabel('Smallest').check()
  await page.getByRole('button', { name: 'Apply' }).click()
  const after = await download(page)

  expect(after.length).toBeLessThan(before.length / 2)
  expect((await PDFDocument.load(after)).getPageCount()).toBe(1)
})

test('can leave nothing outside a crop in the file', async ({ page }) => {
  await open(page, await makePdf(['hidden words']))
  await page.locator('.grid-item').first().click()
  await page.getByRole('button', { name: 'Crop', exact: true }).click()
  // Cut the left edge in, with the keyboard.
  await page.getByRole('button', { name: 'Crop left edge' }).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const textOf = async (bytes: Buffer) => (await PDFDocument.load(bytes)).getPage(0).node.Resources()?.toString() ?? ''
  const first = await download(page)
  expect((await PDFDocument.load(first)).getPage(0).getCropBox().width).toBeLessThan(300)
  // A font in the page's resources means there is still text in there.
  const fonts = /\/Font <<\s*\//
  expect(await textOf(first)).toMatch(fonts)

  await page.getByRole('button', { name: 'Document…' }).click()
  await page.getByLabel('Remove what was cropped off').check()
  await page.getByRole('button', { name: 'Apply' }).click()
  expect(await textOf(await download(page))).not.toMatch(fonts)
})

test('stamps a watermark in a script the fonts do not have', async ({ page }) => {
  await open(page, await makePdf(['one', 'two']))
  await page.getByRole('button', { name: 'Document…' }).click()
  await page.getByLabel('Stamp text on every page').check()
  await page.getByPlaceholder('CONFIDENTIAL').fill('Секретно 机密 سري')
  await page.getByRole('button', { name: 'Apply' }).click()

  const out = await PDFDocument.load(await download(page))
  for (const sheet of out.getPages()) expect(sheet.node.Resources()?.toString()).toMatch(/\/XObject <<\s*\//)
})
