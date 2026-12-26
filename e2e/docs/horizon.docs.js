import { expect, test } from '@playwright/test'
import { caption, chooseFile, click, exampleHzn, record } from './support.js'

const mask = { name: 'Example yard.hzn', mimeType: 'text/plain', buffer: exampleHzn() }

test('set-site', async ({ page }) => {
  await page.goto('/#setup')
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
    await page.waitForTimeout(500)
    await click(page, page.getByRole('button', { name: 'Save' }))
    await page.getByRole('heading', { name: 'Site' }).scrollIntoViewIfNeeded()
    await caption(page, 'Saved on this device')
    await page.waitForTimeout(800)
  })

  await expect(page.getByText('Saved: Chicago')).toBeVisible()
})

test('import-mask', async ({ page }) => {
  await page.goto('/#tonight')
  const link = page.getByRole('link', { name: 'Import your horizon mask' })
  await expect(link).toBeVisible()

  await record(page, 'import-mask', async () => {
    await click(page, link)
    await caption(page, 'Choose the file you shared from Observer Pro')
    await chooseFile(page, page.getByText('Import mask'), mask)
    await expect(page.getByRole('heading', { name: 'Example yard' })).toBeVisible()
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
      await expect(page.getByRole('heading', { name: 'Example yard' })).toBeVisible()
      await caption(page, 'Imported')
    })

    await expect(page.getByRole('alert')).toHaveCount(0)
  })
})
