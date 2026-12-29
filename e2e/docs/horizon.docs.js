import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { caption, chooseFile, click, exampleHzn, record } from './support.js'

const mask = { name: 'Example yard.hzn', mimeType: 'text/plain', buffer: exampleHzn() }

test.describe('the site form', () => {
  // Tall enough for the whole form, so nothing scrolls. Scrolling costs the most bytes.
  test.use({ viewport: { width: 720, height: 840 } })

  test('set-site', async ({ page }) => {
    await page.goto('/#setup')
    // Only the form is the subject. The sections below, and the line on whether the browser keeps data,
    // keep their room but aren't drawn, which keeps the GIF small.
    await page.addStyleTag({
      content: 'main section:first-of-type ~ *, main section:first-of-type > p[aria-live] { visibility: hidden }',
    })
    const field = (/** @type {string} */ name) => page.getByLabel(name, { exact: true })
    await expect(field('Name')).toBeVisible()

    await record(page, 'set-site', async () => {
      await caption(page, 'Where you observe from')
      // A city center. Never record a real site.
      for (const [name, text] of [['Name', 'Chicago'], ['Latitude', '41.88'], ['Longitude', '87.63'], ['Elevation', '182']]) {
        await click(page, field(String(name)))
        await field(String(name)).pressSequentially(String(text), { delay: 80 })
      }
      await caption(page, 'West is negative: ± adds the minus sign')
      await click(page, page.getByRole('button', { name: 'Change the sign of longitude' }))
      await click(page, page.getByRole('button', { name: 'Save' }))
      // The GIF holds its last frame, so no pause is needed here. Every moving second costs bytes.
      await caption(page, 'Saved on this device')
    })

    await expect(page.getByText('Saved: Chicago')).toBeVisible()
  })
})

test('import-mask', async ({ page }) => {
  await page.goto('/#tonight')
  const link = page.getByRole('link', { name: 'Import your horizon mask' })
  await expect(link).toBeVisible()

  await record(page, 'import-mask', async () => {
    await click(page, link)
    await caption(page, 'Choose the file you shared from Observer Pro')
    await chooseFile(page, page.getByText('Import mask'), mask)
    await expect(page.getByRole('radio', { name: 'Example yard' })).toBeChecked()
    await caption(page, 'Green is trees: north at both ends, south in the middle')
    await page.waitForTimeout(800)
  })

  await expect(page.getByRole('img', { name: 'Height of the trees' })).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 640 } })

  test('import-error', async ({ page }) => {
    await page.goto('/#setup')
    await expect(page.getByText('Import mask')).toBeVisible()
    // The sections after the tree line are left out, which keeps the GIF small.
    await page.addStyleTag({ content: 'main section:nth-of-type(n + 3), main > p { display: none }' })

    await record(page, 'import-error', async () => {
      await caption(page, 'Choosing the wrong file')
      await chooseFile(page, page.getByText('Import mask'), {
        name: 'Observing notes.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Clear skies, light wind'),
      })
      await expect(page.getByRole('alert')).toContainText('Couldn’t import Observing notes.txt')
      await caption(page, 'The message names the line it couldn’t read')
      await page.waitForTimeout(800)
      await caption(page, 'Choose the .hzn file instead')
      await chooseFile(page, page.getByText('Import mask'), mask)
      await expect(page.getByRole('radio', { name: 'Example yard' })).toBeChecked()
      await caption(page, 'Imported')
    })

    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('switch-masks', async ({ page }) => {
    await page.goto('/#setup')
    await chooseFile(page, page.getByText('Import mask'), mask)
    // The same made-up trees at under half the height, as if the leaves were down.
    const bare = exampleHzn()
      .toString()
      .split('\n')
      .map((line) => line.split(',').map(Number))
      .map(([az = 0, alt = 0]) => `${az},${(alt * 0.4).toFixed(2)}`)
      .join('\n')
    // Start at the tree line section, with room below it for the captions.
    await page.addStyleTag({ content: 'main { padding-bottom: 640px }' })
    await page.getByRole('heading', { name: 'Tree line' }).evaluate((heading) => heading.scrollIntoView())

    await record(page, 'switch-masks', async () => {
      await caption(page, 'Import a second mask')
      await chooseFile(page, page.getByText('Import mask'), {
        name: 'Bare branches.hzn',
        mimeType: 'text/plain',
        buffer: Buffer.from(bare),
      })
      await expect(page.getByRole('radio', { name: 'Bare branches' })).toBeChecked()
      await caption(page, 'Both are kept, and the new one is in use')
      await click(page, page.getByRole('radio', { name: 'Example yard' }))
      await caption(page, 'Choose the one for tonight')
      await click(page, page.getByRole('link', { name: 'Tonight' }))
      await expect(page.getByRole('link', { name: 'Example yard' })).toBeVisible()
      await caption(page, 'Tonight names the tree line in use')
    })
  })

  test('save-mask', async ({ page }) => {
    await page.goto('/#setup')
    await chooseFile(page, page.getByText('Import mask'), mask)
    const save = page.getByRole('button', { name: 'Save as a file: Example yard' })
    // Start at the tree line section, with room below it for the captions.
    // The sections after the tree line are left out, which keeps the GIF small.
    await page.addStyleTag({ content: 'main { padding-bottom: 640px } main section:nth-of-type(n + 3), main > p { display: none }' })
    await page.getByRole('heading', { name: 'Tree line' }).evaluate((heading) => heading.scrollIntoView())

    await record(page, 'save-mask', async () => {
      await caption(page, 'Save this tree line as a file')
      const download = page.waitForEvent('download')
      await click(page, save)
      const file = await download
      const buffer = readFileSync(await file.path())
      await expect(page.getByRole('status').filter({ hasText: 'Saved Example yard.hzn' })).toBeVisible()
      await caption(page, 'A .hzn horizon file')
      await click(page, page.getByRole('button', { name: 'Remove Example yard' }))
      await click(page, page.getByRole('button', { name: 'Remove', exact: true }))
      await caption(page, 'Removed here, so bring it back from the file')
      await chooseFile(page, page.getByText('Import mask'), {
        name: file.suggestedFilename(),
        mimeType: 'text/plain',
        buffer,
      })
      await expect(page.getByRole('radio', { name: 'Example yard' })).toBeChecked()
      await caption(page, 'The same tree line')
    })

    await expect(page.getByRole('img', { name: 'Height of the trees' })).toBeVisible()
  })

  test('backup', async ({ page }) => {
    // A city center and made-up trees. Never record a real site.
    const site = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
    const points = exampleHzn()
      .toString()
      .split('\n')
      .map((line) => line.split(',').map(Number))
      .map(([az, alt]) => ({ az, alt }))
    const horizons = [{ id: 'mask-1', name: 'Example yard', points }]
    const saved = JSON.stringify({ site, horizons, horizonId: 'mask-1' })
    await page.addInitScript((text) => localStorage.setItem('zenithqueue.settings', text), saved)
    await page.goto('/#setup')
    const exportButton = page.locator('section').getByRole('button', { name: 'Export settings' })
    // Room below the last section, so the captions don't cover its buttons.
    await page.addStyleTag({ content: 'main { padding-bottom: 240px }' })
    // Start at the Backup section, to keep the picture still.
    await page.getByRole('heading', { name: 'Backup' }).evaluate((heading) => heading.scrollIntoView())

    await record(page, 'backup', async () => {
      await caption(page, 'Save your settings to a file')
      const download = page.waitForEvent('download')
      await click(page, exportButton)
      const file = await download
      const buffer = readFileSync(await file.path())
      await caption(page, 'To bring them back, choose that file')
      await chooseFile(page, page.getByText('Restore from a file'), {
        name: file.suggestedFilename(),
        mimeType: 'application/json',
        buffer,
      })
      const replace = page.getByRole('button', { name: 'Replace my settings' })
      await replace.evaluate((button) => button.scrollIntoView({ block: 'center' }))
      await caption(page, 'Check what is in it, then confirm')
      await click(page, replace)
      await expect(page.getByRole('status').filter({ hasText: 'Settings restored.' })).toBeVisible()
      await caption(page, 'Restored')
    })

    await expect(page.getByRole('complementary', { name: 'Backup reminder' })).toHaveCount(0)
  })
})
