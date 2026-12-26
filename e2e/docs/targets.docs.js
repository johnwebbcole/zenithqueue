import { expect, test } from '@playwright/test'
import { caption, click, exampleHzn, record } from './support.js'

/** A city center and a made-up tree line. Never record a real site. */
const settings = {
  site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
  horizon: {
    name: 'Example yard',
    points: exampleHzn()
      .toString()
      .split('\n')
      .map((line) => {
        const [az, alt] = line.split(',').map(Number)
        return { az, alt }
      }),
  },
}

test.use({ viewport: { width: 390, height: 640 } })

test('targets', async ({ page }) => {
  // The same "tonight" whenever this is recorded.
  await page.clock.setFixedTime(new Date('2027-01-08T16:00:00-06:00'))
  await page.addInitScript((saved) => localStorage.setItem('zenithqueue.settings', saved), JSON.stringify(settings))
  await page.goto('/#tonight')
  const link = page.getByRole('link', { name: 'Targets' })
  await expect(link).toBeVisible()
  const list = page.locator('main > ul')

  await record(page, 'targets', async () => {
    await click(page, link)
    await caption(page, 'What is clear of your trees tonight')
    await caption(page, 'Each bar runs from dusk to dawn')
    await page.mouse.wheel(0, 420)
    await caption(page, 'Mosaic: too big for one picture with this scope')
    await page.mouse.wheel(0, -420)
    await caption(page, 'Choose the other scope')
    await click(page, page.getByText('FLT 91 + 0.8x'))
    await page.mouse.wheel(0, 420)
    await caption(page, 'It fits in this wider frame')
    await page.waitForTimeout(800)
  })

  await expect(page.getByRole('radio', { name: 'FLT 91 + 0.8x' })).toBeChecked()
  await expect(list).toBeVisible()
})
