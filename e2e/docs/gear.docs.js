import { expect, test } from '@playwright/test'
import { caption, click, record } from './support.js'

// Every scroll redraws the whole picture, so a small one keeps the GIF within its limit.
test.use({ viewport: { width: 360, height: 560 } })

test('edit-scope', async ({ page }) => {
  await page.goto('/#setup')
  // Room below the last section, so the captions don't cover its buttons.
  await page.addStyleTag({ content: 'main { padding-bottom: 640px }' })
  const heading = page.getByRole('heading', { name: 'Scopes' })
  await heading.evaluate((element) => element.scrollIntoView())

  await record(page, 'edit-scope', async () => {
    await caption(page, 'Change a scope to match yours')
    await click(page, page.getByRole('button', { name: 'Edit EdgeHD 8' }))
    const form = page.getByRole('form', { name: 'Edit EdgeHD 8' })
    const reducer = form.getByLabel('Reducer or Barlow')
    await reducer.evaluate((input) => input.scrollIntoView({ block: 'center' }))
    await caption(page, 'Add a 0.7 reducer')
    await click(page, reducer)
    await reducer.selectText()
    await reducer.pressSequentially('0.7', { delay: 150 })
    await caption(page, 'The frame follows as you type')
    await click(page, form.getByRole('button', { name: 'Save' }))
    await heading.evaluate((element) => element.scrollIntoView())
    await caption(page, 'Saved')
  })

  await expect(page.getByText('1422.4 mm')).toBeVisible()
})

test('filter-wheel', async ({ page }) => {
  await page.goto('/#setup')
  await page.addStyleTag({ content: 'main { padding-bottom: 640px }' })
  await page.getByRole('button', { name: 'Add a filter' }).click()
  const form = page.getByRole('form', { name: 'New filter' })
  await form.evaluate((element) => element.scrollIntoView())

  await record(page, 'filter-wheel', async () => {
    await caption(page, 'Add your own filter')
    await click(page, form.getByLabel('Name'))
    await form.getByLabel('Name').pressSequentially('Narrow Ha', { delay: 80 })
    await click(page, form.getByLabel('Ha', { exact: true }))
    await click(page, form.getByRole('button', { name: 'Save' }))
    const up = page.getByRole('button', { name: 'Move Narrow Ha up' })
    await up.evaluate((button) => button.scrollIntoView({ block: 'center' }))
    await caption(page, 'The arrows move it to its slot')
    await click(page, up)
    await up.evaluate((button) => button.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(1000)
  })

  await expect(page.getByText('5. Narrow Ha')).toBeVisible()
})
