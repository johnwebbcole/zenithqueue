import { expect, test } from '@playwright/test'
import { caption, click, record } from './support.js'

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@playwright/test').Locator} Locator */

test.use({ viewport: { width: 390, height: 640 } })

/** @param {Locator} target */
async function middle(target) {
  const box = await target.boundingBox()
  if (!box) throw new Error('The point is not on screen')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/**
 * @param {Page} page
 * @param {Locator} target
 * @param {number} right  pixels
 * @param {number} up  pixels
 */
async function drag(page, target, right, up) {
  const from = await middle(target)
  await page.mouse.move(from.x, from.y, { steps: 10 })
  await page.waitForTimeout(300)
  await page.mouse.down()
  await page.mouse.move(from.x + right, from.y - up, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(500)
}

test('edit-mask', async ({ page }) => {
  await page.goto('/#setup')
  const start = page.getByRole('button', { name: 'Start with an open horizon' })
  await expect(start).toBeVisible()
  // Room below, so the tree line section can sit at the top with the captions clear of its buttons.
  // The sections after it are left out, which keeps the GIF small.
  await page.addStyleTag({ content: 'main { padding-bottom: 640px } main section:nth-of-type(n + 3) { display: none }' })
  const toTop = () => page.getByRole('heading', { name: 'Tree line' }).evaluate((heading) => heading.scrollIntoView())
  await toTop()
  const point = (/** @type {number} */ az) => page.getByRole('button', { name: new RegExp(`^Point at direction ${az}°`) })

  await record(page, 'edit-mask', async () => {
    await caption(page, 'No tree line yet? Draw one')
    await click(page, start)
    await toTop()
    await caption(page, 'Drag a point to the top of the trees')
    await drag(page, point(180), 0, 100)
    await caption(page, 'Tap the line to add a point')
    const [south, southwest] = [await middle(point(180)), await middle(point(225))]
    await page.mouse.move((south.x + southwest.x) / 2, (south.y + southwest.y) / 2, { steps: 10 })
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForTimeout(500)
    await drag(page, page.locator('.handle.selected'), 0, 60)
    await caption(page, 'Nothing changes until you save')
    await click(page, page.locator('button.save'))
    await toTop()
    await expect(page.getByRole('radio', { name: 'Tree line' })).toBeChecked()
    await caption(page, 'Saved. Choose Edit to change it')
  })
})
